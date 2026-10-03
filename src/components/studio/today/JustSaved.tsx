import Image from "next/image";
import Link from "next/link";
import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { SavedTileView } from "@/lib/data/studio";

// "Just saved to your Swatchbook" on Today (Studio.dc.html:79-88): the last six saved images
// over their source caption, each opening that item in the Swatchbook. A stored image fills
// its tile, cropped to it, on paper-2; the seed's items, which have no file, keep their color
// tile (or the flat a sketch scan draws). Six columns of 120px tiles as drawn; three columns of 96px
// tiles on phones, and three at the narrowest desktop width (1024 to 1279), where six would
// be under 50px wide.

export interface JustSavedProps {
  tiles: SavedTileView[];
  className?: string;
}

const TILE = "h-24 forced-color-adjust-none sm:h-[120px]";

// Uploads (/api/files/...) go through the Next image optimizer, so a tile loads a 120px copy
// rather than the original photo (up to 15 MB); anything else (a blob or data address) as is.
const optimizable = (src: string) => src.startsWith("/api/files/");

export function JustSaved({ tiles, className }: JustSavedProps) {
  if (tiles.length === 0) {
    return (
      <p className={cx("text-15 text-ink-2", className)}>
        Nothing saved yet. Use Capture to keep a photo, a link or a note here.
      </p>
    );
  }

  return (
    <ul
      className={cx(
        "grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6",
        className,
      )}
    >
      {tiles.map((tile) => (
        <li key={tile.id} className="min-w-0">
          <Link
            href={`/studio/swatchbook?item=${tile.id}`}
            className="group flex flex-col gap-1.5"
          >
            {tile.src ? (
              // The caption names the link, so the picture is decorative. It sits on paper-2,
              // never its own first color: a background-removed cut-out would vanish into it.
              <span className={cx("relative block overflow-hidden bg-paper-2", TILE)}>
                <Image src={tile.src} alt="" fill unoptimized={!optimizable(tile.src)} sizes="120px" className="object-cover" />
              </span>
            ) : tile.garment ? (
              // A sketch scan shows the flat it draws, outline only (Swatchbook.dc.html:63).
              <GarmentPlaceholder
                garment={tile.garment}
                color={tile.color}
                detail={false}
                strokeWidth={1.7}
                className={TILE}
              />
            ) : (
              <span className={cx("block", TILE)} style={{ backgroundColor: tile.color }} />
            )}
            <span className="text-12 text-ink-2 transition-colors group-hover:text-ink">
              {/* Its name first, so links to different items never read the same ("Uploaded"). */}
              <span className="sr-only">{tile.label}, </span>
              {tile.caption}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
