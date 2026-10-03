"use client";

import { useEffect } from "react";
import { OWNER_MARK } from "@/lib/analytics/owner";

// Leaves the signed-in student's username in this browser, so their own visits to their
// portfolio are never recorded (src/components/portfolio/VisitBeacon.tsx). Mounted once in
// src/app/studio/layout.tsx, so any Studio page leaves it. Renders nothing.

export function RememberOwner({ username }: { username: string }) {
  useEffect(() => {
    try {
      window.localStorage.setItem(OWNER_MARK, username);
    } catch {
      // Storage blocked: the event route's persona cookie check still applies.
    }
  }, [username]);
  return null;
}
