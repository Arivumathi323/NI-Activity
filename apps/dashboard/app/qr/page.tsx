import type { Metadata } from "next";
import QRCode from "qrcode";

export const metadata: Metadata = { title: "Registration QR" };

export default async function QrPage() {
  const url = process.env.NEXT_PUBLIC_REGISTER_URL ?? "http://localhost:3000";
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0d2817", light: "#ffffff" } });
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-br from-herb-900 to-ink-950 p-6 text-center text-white">
      <div>
        <p className="text-sm uppercase tracking-[0.3em] text-gold-light">National Institute of Siddha</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Register for Siddha events</h1>
        <p className="mt-2 text-lg text-herb-100">சித்த நிகழ்வுகளுக்குப் பதிவு செய்யுங்கள்</p>
        <div className="mx-auto mt-8 w-[min(70vh,80vw)] rounded-3xl bg-white p-6 shadow-2xl" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-6 font-mono text-xl text-gold-light">{url.replace(/^https?:\/\//, "")}</p>
        <a href="/" className="mt-6 inline-block text-sm text-herb-200 underline">
          ← Back to dashboard
        </a>
      </div>
    </main>
  );
}
