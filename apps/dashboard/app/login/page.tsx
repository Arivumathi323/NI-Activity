import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-br from-ink-950 via-herb-900 to-ink-950 p-4">
      <LoginForm reason={r ?? null} />
    </main>
  );
}
