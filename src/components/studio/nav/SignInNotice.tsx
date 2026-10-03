"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { signInAsShownStudent } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { StudioUserView } from "@/lib/data/studio";
import { settle } from "@/lib/saving";

// The Studio for a browser nobody has signed in on (no persona cookie, src/lib/data/persona.ts):
// the server's default student, read only, because every save refuses until the browser signs
// in. This says so before anything is tried, and offers the two ways on: sign in as the student
// shown (signInAsShownStudent), or start a student of one's own on onboarding. In the sidebar
// from lg up ("sidebar", under the discipline line), and as a strip at the top of the page below lg.

export interface SignInNoticeProps {
  user: Pick<StudioUserView, "fullName" | "firstName">;
  placement: "sidebar" | "strip";
  className?: string;
}

export function SignInNotice({ user, placement, className }: SignInNoticeProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    if (pending) return;
    setPending(true);
    setError("");
    const result = await settle(signInAsShownStudent());
    setPending(false);
    if (result.ok) router.refresh();
    else setError(result.error);
  }

  const sidebar = placement === "sidebar";
  return (
    <aside
      aria-label="Not signed in"
      className={cx(
        sidebar
          ? "mb-3.5 flex shrink-0 flex-col gap-2.5 rounded-nav border border-line bg-paper p-3"
          : "flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-line bg-paper-2 px-4 py-3 md:px-9",
        className,
      )}
    >
      <p className={cx("text-ink-2", sidebar ? "text-13" : "min-w-0 flex-1 basis-[260px] text-14")}>
        <span className="font-semibold text-ink">Not signed in.</span> You are looking at {user.fullName}&rsquo;s
        Studio, and nothing you change here saves.
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="dark" size="sm" onClick={signIn} aria-disabled={pending || undefined}>
          {pending ? "Signing in" : `Sign in as ${user.firstName}`}
        </Button>
        <Link
          href="/onboarding"
          className="text-13 font-medium text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline touch-target"
        >
          Start your own
        </Link>
      </div>
      {error ? (
        <p role="alert" className="w-full text-13 text-ink">
          {error}
        </p>
      ) : null}
    </aside>
  );
}
