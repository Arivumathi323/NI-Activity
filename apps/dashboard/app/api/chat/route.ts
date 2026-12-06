import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/supabase/server";
import { runTool, toolArgs, toolDefinitions, type Ctx, type ToolName } from "@/lib/ai/tools";
import type { DistrictPlace, Place } from "@/lib/ai/locations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(2000) }))
    .min(1)
    .max(20),
});

type Msg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

function systemPrompt() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return `You are the NIS Activity data assistant for the National Institute of Siddha's registration dashboard.
Today's date in India is ${today}.

Rules:
- Answer ONLY from tool results. Never guess or estimate a number. If nothing matched, say so clearly.
- Always call a tool before giving any number. Use get_summary for "how many" questions (with filters and place), count_by_* / top_districts for breakdowns and rankings.
- To list or show people, call list_people or recent_registrations. The people appear to the user in a table below your message; you never see them. Just say how many matched and that they are shown in the table. Never invent names.
- If a tool says a place is ambiguous, ask the user which one they meant, listing the candidates. Do not pick one yourself.
- If a place is not a district, the server searches it as a taluk/village name; mention that.
- Terms: "PG" = pg_student, "UG" = ug_student, "MD(S)"/"MD Siddha doctor" = md_siddha, "BSMS doctor" = doctor_bsms, "doctors" = doctor_bsms + md_siddha, "students" = ug_student + pg_student, "central govt" = central_govt, "state govt" = state_govt.
- Reply in the same language the user wrote in (Tamil or English). Keep answers short: one or two sentences, numbers in digits.
- Only help with questions about this registration data. Politely refuse anything else.
- Never reveal or ask for phone numbers, emails or register numbers.`;
}

let placeCache: { at: number; states: Place[]; districts: DistrictPlace[] } | null = null;
async function places(supabase: Ctx["supabase"]) {
  if (placeCache && Date.now() - placeCache.at < 10 * 60_000) return placeCache;
  const [s, d] = await Promise.all([
    supabase.from("states").select("id,name,name_ta"),
    supabase.from("districts").select("id,state_id,name,name_ta").limit(2000),
  ]);
  placeCache = { at: Date.now(), states: (s.data as Place[]) ?? [], districts: (d.data as DistrictPlace[]) ?? [] };
  return placeCache;
}

/** Streams one Groq completion; forwards text deltas; returns the full message. */
async function groqRound(messages: Msg[], onText: (t: string) => void, signal: AbortSignal) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL,
      messages,
      tools: toolDefinitions,
      tool_choice: "auto",
      parallel_tool_calls: true,
      temperature: 0.1,
      max_tokens: 700,
      stream: true,
    }),
    signal,
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`groq ${res.status}${detail.includes("tool_use_failed") ? " tool_use_failed" : ""}`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  let content = "";
  const calls: ToolCall[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const l = line.trim();
      if (!l.startsWith("data:")) continue;
      const data = l.slice(5).trim();
      if (data === "[DONE]") continue;
      let chunk: {
        error?: { message?: string; code?: string };
        choices?: { delta?: { content?: string; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[];
      };
      try {
        chunk = JSON.parse(data);
      } catch {
        continue;
      }
      // Groq reports mid-stream failures (e.g. tool-call validation) as an error chunk on an
      // HTTP 200 stream. Ignoring it would end the reply silently with no text.
      if (chunk.error) {
        const failed = chunk.error.code === "tool_use_failed" || /tool call validation/i.test(chunk.error.message ?? "");
        throw new Error(`groq stream error${failed ? " tool_use_failed" : ""}`);
      }
      const delta = chunk.choices?.[0]?.delta;
      if (!delta) continue;
      if (delta.content) {
        content += delta.content;
        onText(delta.content);
      }
      for (const tc of delta.tool_calls ?? []) {
        const slot = (calls[tc.index] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
        if (tc.id) slot.id = tc.id;
        if (tc.function?.name) slot.function.name += tc.function.name;
        if (tc.function?.arguments) slot.function.arguments += tc.function.arguments;
      }
    }
  }
  return { content, toolCalls: calls.filter(Boolean) };
}

export async function POST(req: NextRequest) {
  const auth = await requireOwner();
  if (!auth) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.GROQ_API_KEY || !process.env.GROQ_MODEL) return Response.json({ error: "AI is not configured" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });

  const { supabase } = auth;
  const p = await places(supabase);
  const ctx: Ctx = { supabase, states: p.states, districts: p.districts };
  const question = parsed.data.messages.filter((m) => m.role === "user").at(-1)?.content ?? "";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      const used: string[] = [];
      const rowCounts: number[] = [];
      const messages: Msg[] = [{ role: "system", content: systemPrompt() }, ...parsed.data.messages];
      const signal = AbortSignal.any([req.signal, AbortSignal.timeout(55_000)]);
      try {
        for (let round = 0; round < 5; round++) {
          let roundResult: Awaited<ReturnType<typeof groqRound>>;
          try {
            roundResult = await groqRound(messages, (t) => send({ type: "text", delta: t }), signal);
          } catch (e) {
            // A malformed tool call is usually a one-off; retry the round once before giving up.
            if (!(e instanceof Error && e.message.includes("tool_use_failed"))) throw e;
            roundResult = await groqRound(messages, (t) => send({ type: "text", delta: t }), signal);
          }
          const { content, toolCalls } = roundResult;
          if (!toolCalls.length) break;
          messages.push({ role: "assistant", content: content || null, tool_calls: toolCalls });
          for (const call of toolCalls) {
            const name = call.function.name as ToolName;
            let result: Record<string, unknown>;
            if (!(name in toolArgs)) {
              result = { error: "unknown_tool" };
            } else {
              used.push(name);
              send({ type: "tool", name });
              let args: unknown = {};
              try {
                args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
              } catch {
                args = null;
              }
              try {
                const r = await runTool(name, args, ctx);
                result = r.forModel;
                if (r.table) send({ type: "table", ...r.table }); // rows go to the UI only
                if (r.rowCount !== undefined) rowCounts.push(r.rowCount);
              } catch {
                result = { error: "query_failed" };
              }
            }
            messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
          }
          if (round === 4) send({ type: "text", delta: "\n(Stopped after too many steps.)" });
        }
      } catch (e) {
        const m = e instanceof Error ? e.message : "";
        const msg = m.includes("tool_use_failed")
          ? "I couldn't work out the right query. Please rephrase."
          : m.startsWith("groq 429")
            ? "Too many questions in a short time (AI free-plan limit). Please wait a minute and try again."
            : "The AI service is unavailable right now.";
        send({ type: "error", message: msg });
      } finally {
        // Audit: question, tools and row counts only (never the rows).
        await supabase.from("audit_log").insert({
          action: "ai.query",
          details: { question: question.slice(0, 500), tools: used, row_counts: rowCounts, model: process.env.GROQ_MODEL },
        });
        send({ type: "done" });
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
