import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { LangProvider } from "@/lib/lang";
import { Shell } from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "NIS Activity · Registration", template: "%s · NIS Activity" },
  description: "Register with the National Institute of Siddha to receive invitations to Siddha events near you.",
  icons: { icon: "/logo.png" },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#143b22" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading the nonce makes every page dynamic, so Next can stamp it on its scripts.
  await headers();
  return (
    <html lang="en">
      <body className="antialiased">
        <LangProvider>
          <Shell>{children}</Shell>
        </LangProvider>
      </body>
    </html>
  );
}
