"use client";

import { Download } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { qrMatrix, qrPath, type QrMatrix } from "@/lib/analytics/qr";
import { cx } from "@/lib/cx";

// The QR code of the student's ?ref=qr portfolio link, for cards at a show, a jury table or
// a sample tag: scans land in Front Row as "QR cards". Drawn in the page as SVG, and saved as
// a PNG (large enough to print at business-card size) or an SVG for a print shop. The
// address is the site's own (the origin this page is open on), so it is known only in the
// browser; until then a blank square holds the place.

export interface QrCardProps {
  /** "/aditirao?ref=qr" */
  path: string;
  className?: string;
}

const QUIET = 4;
/** PNG pixels per module: a version 3 code (29 modules) comes out at 1110px square. */
const PNG_SCALE = 30;

const subscribe = () => () => {};
const clientOrigin = () => window.location.origin;
const serverOrigin = () => "";

function fileBase(path: string): string {
  const username = path.split("?")[0].replace(/^\/+/, "") || "portfolio";
  return `${username}-portfolio-qr`;
}

function download(href: string, name: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
}

function svgFile(matrix: QrMatrix): string {
  const side = matrix.size + QUIET * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="#ffffff"/><path fill="#000000" d="${qrPath(matrix, QUIET)}"/></svg>`;
}

export function QrCard({ path, className }: QrCardProps) {
  const { toast } = useToast();
  const origin = useSyncExternalStore(subscribe, clientOrigin, serverOrigin);
  const address = origin ? `${origin}${path}` : "";
  const matrix = useMemo(() => {
    if (!address) return null;
    try {
      return qrMatrix(address);
    } catch {
      return null;
    }
  }, [address]);
  const side = matrix ? matrix.size + QUIET * 2 : 0;

  function savePng() {
    if (!matrix) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side * PNG_SCALE;
    const context = canvas.getContext("2d");
    if (!context) {
      toast({ title: "Could not make the picture", description: "Save the SVG instead." });
      return;
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000000";
    matrix.modules.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) context.fillRect((x + QUIET) * PNG_SCALE, (y + QUIET) * PNG_SCALE, PNG_SCALE, PNG_SCALE);
      }),
    );
    canvas.toBlob((blob) => {
      if (!blob) {
        toast({ title: "Could not make the picture", description: "Save the SVG instead." });
        return;
      }
      const url = URL.createObjectURL(blob);
      download(url, `${fileBase(path)}.png`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: "QR code saved" });
    }, "image/png");
  }

  function saveSvg() {
    if (!matrix) return;
    const url = URL.createObjectURL(new Blob([svgFile(matrix)], { type: "image/svg+xml" }));
    download(url, `${fileBase(path)}.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: "QR code saved" });
  }

  return (
    <div className={cx("flex items-start gap-4", className)}>
      {/* A light island, so the code keeps its contrast whatever surface it sits on. */}
      <div data-surface="light" className="size-24 shrink-0 border border-line bg-card p-1 forced-color-adjust-none">
        {matrix ? (
          <svg viewBox={`0 0 ${side} ${side}`} className="size-full text-ink" shapeRendering="crispEdges" role="img" aria-label={`QR code for ${address}`}>
            <path d={qrPath(matrix, QUIET)} fill="currentColor" />
          </svg>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-13 text-ink-2">Print this code on your cards. Scans count as QR cards here.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" icon={Download} aria-disabled={!matrix || undefined} onClick={savePng}>
            Save QR code
          </Button>
          <Button variant="quiet" size="sm" aria-disabled={!matrix || undefined} onClick={saveSvg}>
            Save as SVG
          </Button>
        </div>
      </div>
    </div>
  );
}
