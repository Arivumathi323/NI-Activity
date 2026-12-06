"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Datum = { key: string; label: string; n: number };

const tooltipStyle = {
  background: "var(--chart-surface)",
  border: "1px solid var(--chart-grid)",
  borderRadius: 10,
  color: "var(--chart-text)",
  fontSize: 12,
};

/** Single-series horizontal bars: one hue (magnitude), no legend, hover tooltip. */
export function HBars({
  data,
  height,
  onSelect,
  selectedKey,
  labelWidth = 110,
}: {
  data: Datum[];
  height?: number;
  onSelect?: (d: Datum) => void;
  selectedKey?: string | null;
  labelWidth?: number;
}) {
  const h = height ?? Math.max(120, data.length * 30 + 20);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 0 }} barCategoryGap={4}>
        <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          width={labelWidth}
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--chart-text)", fontSize: 12 }}
          interval={0}
        />
        <Tooltip cursor={{ fill: "var(--chart-grid)", opacity: 0.5 }} contentStyle={tooltipStyle} formatter={(v) => [Number(v).toLocaleString("en-IN"), "Registrations"]} />
        <Bar
          dataKey="n"
          radius={[0, 4, 4, 0]}
          maxBarSize={22}
          isAnimationActive
          animationDuration={700}
          label={{ position: "right", fill: "var(--chart-text)", fontSize: 12 }}
          onClick={(d) => onSelect?.((d as unknown as { payload: Datum }).payload)}
          cursor={onSelect ? "pointer" : undefined}
          shape={(props: unknown) => {
            const p = props as { x: number; y: number; width: number; height: number; payload: Datum };
            const active = !selectedKey || p.payload.key === selectedKey;
            const r = Math.min(4, p.width / 2);
            const { x, y, width: w, height: hh } = p;
            return (
              <path
                d={`M${x},${y} h${Math.max(0, w - r)} a${r},${r} 0 0 1 ${r},${r} v${Math.max(0, hh - 2 * r)} a${r},${r} 0 0 1 -${r},${r} h-${Math.max(0, w - r)} z`}
                fill={p.payload.key === selectedKey ? "var(--chart-accent)" : "var(--chart-series)"}
                opacity={active ? 1 : 0.45}
              />
            );
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DailyLine({ data }: { data: { day: string; n: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -16 }}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--chart-text)", fontSize: 11 }} tickFormatter={(d: string) => d.slice(5)} minTickGap={16} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--chart-text)", fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [Number(v).toLocaleString("en-IN"), "Sign-ups"]} cursor={{ stroke: "var(--chart-text)", strokeDasharray: "3 3" }} />
        <Line type="monotone" dataKey="n" stroke="var(--chart-series)" strokeWidth={2} dot={{ r: 4, fill: "var(--chart-series)", stroke: "var(--chart-surface)", strokeWidth: 2 }} activeDot={{ r: 6 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
