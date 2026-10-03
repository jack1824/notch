"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOutStudent } from "@/app/dev/actions";
import { Button } from "@/components/ui/Button";
import { settle } from "@/lib/saving";

// "Sign out" on /dev: marks this browser as nobody on this server (signOutStudent). The Studio
// then sends it to onboarding, which treats it as someone new, the way a first visit from the
// landing page would be.

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  async function signOut() {
    if (pending) return;
    setPending(true);
    const result = await settle(signOutStudent());
    setPending(false);
    setStatus(result.ok ? "Signed out. The Studio now sends this browser to onboarding." : result.error);
    if (result.ok) router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="quiet" size="sm" onClick={signOut} aria-disabled={pending || undefined}>
        {pending ? "Signing out" : "Sign out"}
      </Button>
      <p role="status" className="text-13 text-ink-2">
        {status}
      </p>
    </div>
  );
}
