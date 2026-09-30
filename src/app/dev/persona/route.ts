import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { isPersona, PERSONA_COOKIE } from "@/lib/data/persona";

// The development persona switch (docs/BUILD_PLAN.md, B0 and L0): /dev/persona?as=aditirao
// (Textile design) or ?as=kabirmenon (Fashion design) signs the Studio in as that student by
// setting the persona cookie, then opens the Studio. Until M4 brings accounts. A development
// route: it 404s in production builds unless NOTCH_DEV_PAGES=1, as the other /dev pages.

const ONE_YEAR = 60 * 60 * 24 * 365;

export function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }
  const persona = request.nextUrl.searchParams.get("as") ?? undefined;
  if (!isPersona(persona)) notFound();

  const response = NextResponse.redirect(new URL("/studio", request.url));
  response.cookies.set(PERSONA_COOKIE, persona, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: ONE_YEAR,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
