import type { Metadata } from "next";
import { headers } from "next/headers";
import { Swatchbook } from "@/components/studio/swatchbook/Swatchbook";
import type { SwatchView } from "@/components/studio/swatchbook/model";
import { getSwatchbook } from "@/lib/data/studio";

export const metadata: Metadata = { title: "Swatchbook" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * The view to paint first when the URL does not ask for one: the grid on a phone, the
 * cutting table elsewhere. Chrome sends Sec-CH-UA-Mobile; other browsers say "Mobi" in the
 * user agent. The page corrects it by the window's real width once it hydrates.
 */
function deviceView(requestHeaders: Headers): SwatchView {
  const mobileHint = requestHeaders.get("sec-ch-ua-mobile") === "?1";
  const mobileAgent = /Mobi/i.test(requestHeaders.get("user-agent") ?? "");
  return mobileHint || mobileAgent ? "grid" : "table";
}

export default async function SwatchbookPage({ searchParams }: PageProps<"/studio/swatchbook">) {
  const [params, data, requestHeaders] = await Promise.all([searchParams, getSwatchbook(), headers()]);
  const view = first(params.view);

  return (
    <Swatchbook
      data={data}
      initial={{
        q: first(params.q),
        color: first(params.color),
        item: first(params.item),
        view: view === "grid" || view === "table" ? view : undefined,
        empty: first(params.empty) === "1",
      }}
      deviceView={deviceView(requestHeaders)}
    />
  );
}
