import { cx } from "@/lib/cx";

// The notch mark that labels everything the Assistant made (docs/DESIGN_SYSTEM.md, "AI output:
// the Assistant label"; Assistant.dc.html:84): 14px, 12px in buttons, always indigo, never the
// project accent, so AI output reads apart from the student's own color. Decorative: the word
// "Assistant" beside it carries the meaning.

export interface AssistantMarkProps {
  size?: 12 | 14;
  className?: string;
}

export function AssistantMark({ size = 14, className }: AssistantMarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true" className={cx("shrink-0", className)}>
      <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
    </svg>
  );
}
