import type { MotionLength } from "@/components/motion/MotionPreview";
import type { AdFormat, AssetSettings, CameraMove } from "@/lib/types";

// The motion ad's settings (docs/SCREENS.md §9, MotionAd.dc.html:60-92), kept in the tool's
// state; every change shows in the preview at once. A rendered video is saved with them as
// its AssetSettings (src/lib/types.ts), so it could be rendered again.

export interface AdSettingsState {
  move: CameraMove;
  /** Depth strength, 0 to 100. */
  depth: number;
  /** The text on the ad, at most 40 characters. */
  text: string;
  length: MotionLength;
  format: AdFormat;
  /** "Add a small Notch credit". */
  credit: boolean;
}

/** The mockup's defaults (MotionAd.dc.html:70, :99): Orbit, 60, 10 s, Reel, credit on. */
export function initialSettings(defaultText: string): AdSettingsState {
  return { move: "orbit", depth: 60, text: defaultText, length: 10, format: "reel", credit: true };
}

/** The text field's limit. */
export const AD_TEXT_MAX = 40;

export const LENGTH_OPTIONS: readonly { value: `${MotionLength}`; label: string }[] = [
  { value: "6", label: "6 s" },
  { value: "10", label: "10 s" },
  { value: "15", label: "15 s" },
];

export const FORMAT_OPTIONS: readonly { value: AdFormat; label: string }[] = [
  { value: "reel", label: "Reel" },
  { value: "story", label: "Story" },
  { value: "square", label: "Square" },
];

/** The part of a project title before its first comma ("Monsoon"). */
export function shortTitle(title: string): string {
  return title.split(",")[0].trim();
}

/** The settings as a generated asset stores them. */
export function assetSettingsOf(settings: AdSettingsState): Required<AssetSettings> {
  return {
    camera: settings.move,
    depth_strength: Math.round(settings.depth),
    text: settings.text.trim(),
    length_s: settings.length,
    format: settings.format,
    credit: settings.credit,
  };
}
