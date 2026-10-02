"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import type { SwatchView } from "./model";

// The Swatchbook toolbar (Swatchbook.dc.html:26-37): the title, the Grid / Cutting table
// switch, and two ways of bringing references in that arrive later (both say so). On phones
// the title and the switch share the first row and Pinterest import gets a row of its own;
// the browser extension is left out there, since phone browsers cannot install one.

const VIEW_OPTIONS = [
  { value: "grid", label: "Grid" },
  { value: "table", label: "Cutting table" },
] as const;

export interface SwatchbookToolbarProps {
  view: SwatchView;
  onViewChange: (view: SwatchView) => void;
}

export function SwatchbookToolbar({ view, onViewChange }: SwatchbookToolbarProps) {
  const { toast } = useToast();

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 pt-5 pb-3 md:px-7 md:pt-6 md:pb-4">
      <h1 className="flex-1 font-serif text-34 md:text-44">Swatchbook</h1>
      <SegmentedControl aria-label="View" options={VIEW_OPTIONS} value={view} onValueChange={onViewChange} />
      {/* One group, so when the row runs out of room (lg to xl) both buttons move under the
          switch together, aligned right. */}
      <div className="flex w-full items-center gap-3 md:ml-auto md:w-auto">
        <Button
          variant="quiet"
          size="sm"
          icon={Download}
          onClick={() =>
            toast({
              title: "Pinterest import is coming soon",
              description: "Until then, paste a pin's link in Capture, or share a pin to Notch from the Pinterest app.",
            })
          }
        >
          Import Pinterest boards
        </Button>
        <Button
          variant="quiet"
          size="sm"
          className="max-md:hidden"
          onClick={() =>
            toast({
              title: "The browser extension is coming soon",
              description: "It will save any image you find on the web to your Swatchbook in one click.",
            })
          }
        >
          Get the browser extension
        </Button>
      </div>
    </div>
  );
}
