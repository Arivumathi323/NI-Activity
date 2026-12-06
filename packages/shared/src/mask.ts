// Masking helpers for the dashboard's presentation mode.

/** "+919876543210" -> "+91 98•••••210" */
export function maskPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const d = e164.replace(/^\+91/, "");
  if (d.length < 5) return "•••";
  return `+91 ${d.slice(0, 2)}${"•".repeat(Math.max(d.length - 5, 1))}${d.slice(-3)}`;
}

/** "priya.s@example.com" -> "pr•••@ex•••.com" */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return "";
  const [user = "", domain = ""] = email.split("@");
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${user.slice(0, 2)}•••@${host.slice(0, 2)}•••${tld}`;
}

/** "ABC12345" -> "ABC•••45" */
export function maskRegisterNumber(v: string | null | undefined): string {
  if (!v) return "";
  if (v.length <= 5) return `${v.slice(0, 1)}•••`;
  return `${v.slice(0, 3)}•••${v.slice(-2)}`;
}
