// A saved page's address as Notch keeps it (pure, so the store's edits and the browser can use
// it as well as the server's link previews in ./link-preview.ts, which re-exports it).

const TRACKING = /^(utm_\w+|igsh|igshid|fbclid|gclid|dclid|msclkid|mc_eid|mc_cid|si|mibextid|invite_code|sender|ref_src|_branch_match_id)$/i;

/** The page address to keep: no fragment, no share-tracking parameters (igsh, utm_*, invite_code...). */
export function cleanPageUrl(url: URL): string {
  const copy = new URL(url.href);
  copy.hash = "";
  for (const key of [...copy.searchParams.keys()]) if (TRACKING.test(key)) copy.searchParams.delete(key);
  return copy.href;
}
