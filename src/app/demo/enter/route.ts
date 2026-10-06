import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { isDemoPersona } from "@/lib/demo";
import { PERSONA_COOKIE, PERSONA_COOKIE_MAX_AGE } from "@/lib/data/persona";
import { readTables } from "@/lib/store/db";

// "Open the Studio" on /demo: /demo/enter?as=<demo student> signs this browser in as one of the
// demo students (src/lib/demo.ts) and opens their Studio. Works in production, unlike
// /dev/persona, and only for the demo students, so it can be shared publicly.

export async function GET(request: NextRequest) {
  const username = request.nextUrl.searchParams.get("as")?.trim().toLowerCase();
  if (!isDemoPersona(username)) notFound();
  const t = await readTables();
  if (!t.profiles.some((profile) => profile.username === username)) notFound();

  const response = NextResponse.redirect(new URL("/studio", request.url));
  response.cookies.set(PERSONA_COOKIE, username, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    maxAge: PERSONA_COOKIE_MAX_AGE,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
