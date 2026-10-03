import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Swatchbook } from "@/components/studio/swatchbook/Swatchbook";
import { parseView, VIEW_COOKIE, type SwatchView } from "@/components/studio/swatchbook/model";
import { getSwatchbook } from "@/lib/data/studio";

export const metadata: Metadata = { title: "Swatchbook" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * The view to paint first when neither the URL nor the student's last choice (VIEW_COOKIE)
 * names one: the grid on a phone, the cutting table elsewhere. Chrome sends
 * Sec-CH-UA-Mobile; other browsers say "Mobi" in the user agent. The page corrects it by the
 * window's real width once it hydrates.
 */
function deviceView(requestHeaders: Headers): SwatchView {
  const mobileHint = requestHeaders.get("sec-ch-ua-mobile") === "?1";
  const mobileAgent = /Mobi/i.test(requestHeaders.get("user-agent") ?? "");
  return mobileHint || mobileAgent ? "grid" : "table";
}

export default async function SwatchbookPage({ searchParams }: PageProps<"/studio/swatchbook">) {
  const [params, data, requestHeaders, cookieStore] = await Promise.all([
    searchParams,
    getSwatchbook(),
    headers(),
    cookies(),
  ]);

  return (
    <Swatchbook
      data={data}
      initial={{
        q: first(params.q),
        color: first(params.color),
        item: first(params.item),
        view: parseView(first(params.view)),
        empty: first(params.empty) === "1",
      }}
      savedView={parseView(cookieStore.get(VIEW_COOKIE)?.value)}
      deviceView={deviceView(requestHeaders)}
    />
  );
}
