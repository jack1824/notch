import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { isPersonaUsername, PERSONA_COOKIE, PERSONA_COOKIE_MAX_AGE } from "@/lib/data/persona";
import { readTables } from "@/lib/store/db";

// The development persona switch (docs/BUILD_PLAN.md, B0 and L0; round 3): /dev/persona?as=
// <username> signs this server's Studio in as any student in the store by setting its persona
// cookie (per instance, NOTCH_INSTANCE), then opens the Studio. Until M4 brings accounts. A
// development route: it 404s in production builds unless NOTCH_DEV_PAGES=1, as the other /dev
// pages, and for a username no student has.

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }
  const username = request.nextUrl.searchParams.get("as")?.trim().toLowerCase();
  if (!isPersonaUsername(username)) notFound();
  const t = await readTables();
  if (!t.profiles.some((profile) => profile.username === username)) notFound();

  const response = NextResponse.redirect(new URL("/studio", request.url));
  response.cookies.set(PERSONA_COOKIE, username, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: PERSONA_COOKIE_MAX_AGE,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
