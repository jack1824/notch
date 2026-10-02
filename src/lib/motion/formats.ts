import type { AdFormat } from "../types";

// What a rendered motion ad is made as (docs/SCREENS.md §9): its pixel size, frame rate,
// bit rate and file type, and what the file is called.
//
// 720 x 1280 for 9:16 (720 x 720 for the square). The ad is recorded in real time, so every
// frame has to be drawn, displaced and encoded within a 30 fps frame budget on the student's
// own phone: 720p is what a mid-range Android phone does smoothly, while 1080 x 1920 is 2.25
// times the pixels to draw and encode and drops frames there. Instagram takes 720p Reels
// and Stories (it shows them at about that size on most phones), and at 5 Mbps a 15 s ad is
// under 10 MB, inside the store's 15 MB limit for one upload.

export interface OutputSize {
  width: number;
  height: number;
}

export const OUTPUT_SIZE: Record<AdFormat, OutputSize> = {
  reel: { width: 720, height: 1280 },
  story: { width: 720, height: 1280 },
  square: { width: 720, height: 720 },
};

/** The frame's width over its height. */
export function aspectOf(format: AdFormat): number {
  const { width, height } = OUTPUT_SIZE[format];
  return width / height;
}

/** "9:16" or "1:1", for captions. */
export function ratioLabel(format: AdFormat): string {
  return format === "square" ? "1:1" : "9:16";
}

/** The recording's video bit rate. Instagram suggests about 3.5 Mbps for 720p; this leaves room. */
export const VIDEO_BITS_PER_SECOND = 5_000_000;

/** The ad's lengths, in seconds. */
export const AD_LENGTHS = [6, 10, 15] as const;
export type AdLength = (typeof AD_LENGTHS)[number];

/**
 * What MediaRecorder is asked for, best first. MP4 with H.264 plays on Instagram and every
 * phone; Chrome (from 126) and Safari record it. WebM is the fallback (Firefox, older Chrome):
 * it plays in browsers and on Android, and the student can convert it for Instagram.
 * avc1.4d401f is H.264 Main at level 3.1, which covers 720 x 1280 at 30 fps.
 */
export const RECORDING_TYPES = [
  "video/mp4;codecs=avc1.4d401f",
  "video/mp4;codecs=avc1.42e01f",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;

/** The first recording type the browser supports, or null when it records none of them. */
export function pickRecordingType(isSupported: (type: string) => boolean): string | null {
  return RECORDING_TYPES.find((type) => isSupported(type)) ?? null;
}

export type VideoType = "video/mp4" | "video/webm";

/** A recording type without its codecs ("video/mp4;codecs=avc1" is "video/mp4"). */
export function baseVideoType(type: string): VideoType | null {
  const base = type.split(";")[0].trim().toLowerCase();
  return base === "video/mp4" || base === "video/webm" ? base : null;
}

/** "MP4" or "WebM". */
export function videoTypeLabel(type: VideoType): string {
  return type === "video/mp4" ? "MP4" : "WebM";
}

/** The file's name: "monsoon-reel-10s.mp4". */
export function videoFileName(text: string, format: AdFormat, lengthS: number, type: VideoType): string {
  const slug =
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || "motion-ad";
  return `${slug}-${format}-${lengthS}s.${type === "video/mp4" ? "mp4" : "webm"}`;
}

/** A size in megabytes to one decimal: "6.2 MB", with a no-break space so the unit never wraps away. */
export function megabytes(bytes: number): string {
  return `${(Math.max(0, bytes) / 1_000_000).toFixed(1)}\u00A0MB`;
}
