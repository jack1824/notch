import "client-only";

import {
  backingFor,
  COMPOSITION_WIDTH,
  lineRect,
  OVERLAY_INK,
  overlayLayout,
  padRect,
  PLATE,
  plateRect,
  toneFor,
  type FrameRect,
  type Measure,
  type OverlayFont,
  type OverlayInput,
  type OverlayTone,
} from "@/lib/motion/overlay";
import type { AdScene } from "./scene";

// Draws the ad's text (src/lib/motion/overlay.ts lays it out) into the scene's overlay, in
// the app's own Instrument Serif and Hanken Grotesk: the families next/font loaded, read
// from the CSS variables globals.css maps them to.

interface Families {
  serif: string;
  sans: string;
}

function families(): Families {
  const style = getComputedStyle(document.documentElement);
  return {
    serif: style.getPropertyValue("--font-serif").trim() || "Georgia, serif",
    sans: style.getPropertyValue("--font-sans").trim() || "system-ui, sans-serif",
  };
}

function font(size: number, face: OverlayFont, names: Families): string {
  return `400 ${size}px ${face === "serif" ? names.serif : names.sans}`;
}

/** Waits for both faces, so the first frame of the video is not set in a fallback font. */
export async function loadOverlayFonts(): Promise<void> {
  const names = families();
  try {
    await Promise.all([document.fonts.load(font(34, "serif", names)), document.fonts.load(font(12, "sans", names))]);
  } catch {
    // A font that fails to load leaves the fallback; the ad still renders.
  }
}

let measuring: CanvasRenderingContext2D | null = null;

function measureWith(names: Families): Measure {
  measuring ??= document.createElement("canvas").getContext("2d");
  return (text, size, face) => {
    if (!measuring) return text.length * size * 0.5;
    measuring.font = font(size, face, names);
    return measuring.measureText(text).width;
  };
}

/** How far the camera moves the photo under the text, as a share of the frame: the ink is checked over all of it. */
const MOTION_MARGIN = 0.04;

/** The shadow color under each ink: night under light ink, paper under dark ink. */
const HALO: Record<OverlayTone, string> = { light: "23, 24, 31", dark: "244, 237, 228" };

/**
 * Lays out and draws the text over the scene's video. Each block (the title with the name,
 * and the credit) takes light or dark ink from what most of the photo under it is; a line
 * that would break up over bright or dark spots there gets a backing (src/lib/motion/overlay.ts):
 * a tight halo under the title, a small plate under the name and the credit.
 */
export function paintAdText(scene: AdScene, input: OverlayInput) {
  const names = families();
  scene.paintOverlay((context, width, height) => {
    const layout = overlayLayout(input, width, height, measureWith(names));
    const under = (rect: FrameRect) => scene.luminanceAt(padRect(rect, MOTION_MARGIN));
    const textTone: OverlayTone = layout.textRect ? toneFor(under(layout.textRect).median) : "light";
    const creditTone: OverlayTone = layout.creditRect ? toneFor(under(layout.creditRect).median) : "light";
    const k = width / COMPOSITION_WIDTH;
    context.textBaseline = "top";
    for (const line of layout.lines) {
      const tone = line.role === "credit" ? creditTone : textTone;
      const backing = backingFor(line.role, tone, under(lineRect(line, width, height)));
      context.font = font(line.size, line.font, names);
      context.textAlign = line.align;

      if (backing === "plate") {
        const plate = plateRect(line);
        const [r, g, b] = PLATE[tone].rgb;
        context.shadowColor = "transparent";
        context.fillStyle = `rgba(${r}, ${g}, ${b}, ${PLATE[tone].alpha})`;
        context.fillRect(plate.x, plate.y, plate.width, plate.height);
      }

      context.fillStyle = OVERLAY_INK[tone][line.role];
      context.shadowOffsetY = 0;
      if (backing === "halo") {
        // A wide soft shadow, then a tight one hugging the letters.
        context.shadowColor = `rgba(${HALO[tone]}, 0.5)`;
        context.shadowBlur = 10 * k;
        context.fillText(line.text, line.x, line.top);
        context.shadowColor = `rgba(${HALO[tone]}, 0.75)`;
        context.shadowBlur = 2.5 * k;
      } else if (backing === "none" && tone === "light") {
        // Calm ground: the soft lift the mockup's light text has. The small lines get a little more.
        context.shadowColor = `rgba(0, 0, 0, ${line.role === "title" ? 0.32 : 0.5})`;
        context.shadowBlur = 5 * k;
        context.shadowOffsetY = 0.5 * k;
      } else {
        context.shadowColor = "transparent";
        context.shadowBlur = 0;
      }
      context.fillText(line.text, line.x, line.top);
    }
  });
}
