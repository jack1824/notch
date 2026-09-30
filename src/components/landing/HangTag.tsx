import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";
import { tagRest, type HangTagData, type HangTagVisual } from "./branch-tags";

// One tool as a manila hang tag on the thread (docs/mockups/landing.html:145-170, markup
// :405-432). The tag hangs from a 1px string that starts at the thread, 38px above it, which
// is also its pivot (transform-origin 50% -38px), so BranchTags can drop it in and swing it.
// It renders at its resting angle, so nothing jumps when the motion takes over. The body is
// manila card with its two top corners notched off and a punched hole; the tag stays manila
// in dark mode, so its text uses the fixed manila inks. The string and the hole are real
// spans (the file draws them as ::before) so their rgba shadow stays exactly as the file has it.

export interface HangTagProps extends Omit<ComponentProps<"li">, "children"> {
  tag: HangTagData;
  /** Position on the thread, 0 to 4: picks the resting angle. */
  index: number;
}

export function HangTag({ tag, index, className, style, ...rest }: HangTagProps) {
  return (
    <li
      data-hang-tag=""
      data-index={index}
      data-draw-in=""
      className={cx(
        "relative origin-[50%_-38px] will-change-transform [@media(max-width:1000px)]:snap-start",
        className,
      )}
      style={{ transform: `rotate(${tagRest(index)}deg)`, ...style }}
      {...rest}
    >
      <span aria-hidden="true" className="absolute top-[-38px] left-1/2 z-[2] h-[54px] w-px bg-ink-2" />
      <div
        className="relative flex min-h-[250px] flex-col gap-2 bg-manila px-4 pt-[34px] pb-4 text-manila-ink [clip-path:polygon(16px_0,calc(100%_-_16px)_0,100%_16px,100%_100%,0_100%,0_16px)]"
        style={{ boxShadow: "0 1px 0 rgba(0,0,0,.05)" }}
      >
        <span
          aria-hidden="true"
          className="absolute top-2.5 left-1/2 size-[11px] -translate-x-1/2 rounded-full bg-paper"
          style={{ boxShadow: "inset 0 0 0 2px rgba(35,31,24,.25)" }}
        />
        <span className="font-mono text-11 leading-[normal] font-medium text-manila-chalk">{tag.no}</span>
        <p className="m-0 font-serif text-[27px] leading-[1.02] font-normal">{tag.name}</p>
        <span className="font-mono text-12 leading-[1.45] text-manila-ink-2">{tag.spec}</span>
        <span
          aria-hidden="true"
          className="absolute right-3 bottom-[84px] left-3 border-t border-dashed"
          style={{ borderTopColor: "rgba(35,31,24,.3)" }}
        />
        <TagVisual kind={tag.visual} />
      </div>
    </li>
  );
}

/** The mini visual at the foot of a tag (.tag-body .vis and the v-* classes, landing.html:153-170). */
function TagVisual({ kind }: { kind: HangTagVisual }) {
  const vis = "relative mt-auto h-[62px]";
  const mono = "font-mono text-[10.5px] leading-[1.4] text-manila-ink-2";
  const cell = { border: "1px solid rgba(35,31,24,.35)" };

  switch (kind) {
    case "repeat":
      return (
        <div
          aria-hidden="true"
          className={vis}
          style={{
            backgroundColor: "#E6DCC8",
            backgroundImage: "radial-gradient(circle,#8E3328 0 5px,transparent 5.5px)",
            backgroundSize: "22px 22px",
            backgroundPosition: "0 0,11px 11px",
          }}
        />
      );
    case "colorway":
      return (
        <div aria-hidden="true" className={cx(vis, "grid grid-cols-[repeat(4,1fr)] gap-1")}>
          <i style={{ background: "#8E3328" }} />
          <i style={{ background: "#1F2754" }} />
          <i style={{ background: "#B08A1E" }} />
          <i style={{ background: "#2F3B2C" }} />
        </div>
      );
    case "weave":
      return (
        <div
          aria-hidden="true"
          className={vis}
          style={{ background: "repeating-linear-gradient(45deg,#2E3A87 0 5px,#E6DCC8 5px 10px)" }}
        />
      );
    case "sample":
      return (
        <div aria-hidden="true" className={cx(vis, "flex gap-1.5")}>
          <i className="block flex-1" style={{ background: "#8E3328" }} />
          <i className="block flex-1" style={{ background: "#9A4038" }} />
          <i className="block flex-1" style={{ background: "#A6524A" }} />
        </div>
      );
    case "craft":
      return (
        <div aria-hidden="true" className={cx(vis, "flex items-center gap-2.5")}>
          <svg viewBox="0 0 60 60" width="58" height="58">
            <rect x="2" y="2" width="56" height="56" fill="#3B3F43" />
            <g fill="#D9C8A5">
              <circle cx="30" cy="30" r="6" />
              <ellipse cx="30" cy="15" rx="4" ry="8" />
              <ellipse cx="30" cy="45" rx="4" ry="8" />
              <ellipse cx="15" cy="30" rx="8" ry="4" />
              <ellipse cx="45" cy="30" rx="8" ry="4" />
            </g>
          </svg>
          <span className={mono}>
            Bagru, dabu
            <br />3 artisans
          </span>
        </div>
      );
    case "range":
      return (
        <div aria-hidden="true" className={cx(vis, "grid grid-cols-[repeat(5,1fr)] grid-rows-[repeat(2,1fr)] gap-[3px]")}>
          <i className="block" style={{ ...cell, background: "#2E3A87" }} />
          <i className="block" style={{ ...cell, background: "#6C7FA8" }} />
          <i className="block" style={cell} />
          <i className="block" style={{ ...cell, background: "#2E3A87" }} />
          <i className="block" style={cell} />
          <i className="block" style={{ ...cell, background: "#6C7FA8" }} />
          <i className="block" style={{ ...cell, background: "#2E3A87" }} />
          <i className="block" style={{ ...cell, background: "#2E3A87" }} />
          <i className="block" style={cell} />
          <i className="block" style={{ ...cell, background: "#9A4A26" }} />
        </div>
      );
    case "fit":
      return (
        <div aria-hidden="true" className={vis}>
          <svg viewBox="0 0 120 62" width="100%" height="62">
            <path d="M14 6 L26 10 L38 6 L48 12 L44 56 L8 56 L4 12 Z" fill="none" stroke="#231F18" strokeWidth="1.2" />
            <circle cx="12" cy="12" r="3.5" fill="#E8B523" stroke="#231F18" strokeWidth=".8" />
            <circle cx="40" cy="40" r="3.5" fill="#E8B523" stroke="#231F18" strokeWidth=".8" />
            <path d="M74 6 L86 10 L98 6 L106 12 L104 56 L68 56 L66 12 Z" fill="#2E3A87" />
            <path d="M54 31 L62 31 M59 27 L63 31 L59 35" stroke="#231F18" fill="none" strokeWidth="1.2" />
          </svg>
        </div>
      );
    case "techpack":
      return (
        <div
          aria-hidden="true"
          className={cx(vis, "border-t border-manila-ink font-mono text-[10.5px] leading-[1.5] text-manila-ink")}
        >
          {[
            ["A Chest", "104"],
            ["B Length", "72"],
            ["C Sleeve", "61"],
          ].map(([label, value]) => (
            <span
              key={label}
              className="flex justify-between border-b"
              style={{ borderBottomColor: "rgba(35,31,24,.25)" }}
            >
              <b className="font-medium">{label}</b>
              <em className="not-italic">{value}</em>
            </span>
          ))}
        </div>
      );
    case "lineup":
      return (
        <div aria-hidden="true" className={vis}>
          <svg viewBox="0 0 120 62" width="100%" height="62" fill="none" stroke="#231F18" strokeWidth="1.1">
            <circle cx="15" cy="7" r="4" />
            <path d="M9 14 L21 14 L24 42 L6 42 Z M11 42 L10 60 M19 42 L20 60" />
            <circle cx="45" cy="7" r="4" />
            <path d="M39 14 L51 14 L55 60 L35 60 Z" />
            <circle cx="75" cy="7" r="4" />
            <path d="M69 14 L81 14 L81 38 L69 38 Z M71 38 L70 60 M79 38 L80 60" />
            <circle cx="105" cy="7" r="4" />
            <path d="M99 14 L111 14 L116 48 L94 48 Z M101 48 L101 60 M109 48 L109 60" />
            <path d="M2 61 L118 61" strokeDasharray="2 2" />
          </svg>
        </div>
      );
    case "fabric":
      return (
        <div aria-hidden="true" className={cx(vis, "flex items-center gap-2.5")}>
          <span
            className="block size-[54px]"
            style={{ background: "repeating-linear-gradient(45deg,#2E3A87 0 4px,#3F4C9A 4px 8px)" }}
          />
          <svg viewBox="0 0 40 40" width="30" height="30">
            <circle cx="20" cy="20" r="17" fill="#9A4A26" />
            <circle cx="15" cy="15" r="2.4" fill="#D9C8A5" />
            <circle cx="25" cy="15" r="2.4" fill="#D9C8A5" />
            <circle cx="15" cy="25" r="2.4" fill="#D9C8A5" />
            <circle cx="25" cy="25" r="2.4" fill="#D9C8A5" />
          </svg>
          <span className={mono}>
            [price]
            <br />
            per look
          </span>
        </div>
      );
  }
}
