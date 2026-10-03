import type { AdFormat, GeneratedAsset } from "./types";

const FORMAT_LABEL: Record<AdFormat, string> = { reel: "Reel", story: "Story", square: "Square" };

/**
 * A generated asset's name, from what it was made with: its text, then its format and length,
 * "Monsoon, Reel 10 s". Without a text, "Motion ad" or "Reel" (generated_assets has no title).
 */
export function assetLabel(asset: Pick<GeneratedAsset, "kind" | "settings">): string {
  const { text, format, length_s: length } = asset.settings;
  const name = text?.trim() || (asset.kind === "reel" ? "Reel" : "Motion ad");
  const shape = [format ? FORMAT_LABEL[format] : null, length ? `${length} s` : null].filter(Boolean).join(" ");
  return shape ? `${name}, ${shape}` : name;
}
