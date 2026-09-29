import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

/**
 * Refreshes the Supabase session for a request. Called from src/proxy.ts (Next 16's name
 * for middleware), which lands in M4 together with the /studio login gate.
 *
 * Returns the response to send on (it carries refreshed auth cookies and no-cache headers)
 * and the user's JWT claims, or null when signed out.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Responses that set auth cookies must not be cached by a CDN.
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Do not add code between creating the client and this call: it refreshes an expired
  // session, and anything in between can log users out at random.
  const { data } = await supabase.auth.getClaims();

  return { response, claims: data?.claims ?? null };
}
