import { Dashboard } from "@/components/Dashboard";

// proxy.ts has already verified: signed in, TOTP (aal2), and listed in owners.
export default function Page() {
  return <Dashboard />;
}
