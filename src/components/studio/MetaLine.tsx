import { cx } from "@/lib/cx";

/**
 * A project's mono meta line, "5 references | 6 looks | due Oct 14" (Studio.dc.html:47), with
 * single spaces around each bar as the mockup renders. A narrow row wraps between parts, never
 * inside one, and a wrapped line never starts or ends on a bar: every part carries a leading
 * " | " (3ch in the mono face), the list is pulled 3ch left and the line clips what sits left
 * of its edge, so the bar in front of the first part on each line is cut away. Screen readers
 * hear the parts separated by commas instead of the bars.
 */
export function MetaLine({ parts, className }: { parts: readonly string[]; className?: string }) {
  return (
    <span className={cx("block overflow-x-clip font-mono text-12 leading-[1.3] text-chalk", className)}>
      <span className="-ml-[3ch] flex flex-wrap">
        {parts.map((part, index) => (
          <span key={index} className="whitespace-pre">
            <span aria-hidden="true">{" | "}</span>
            {index > 0 ? <span className="sr-only">, </span> : null}
            {part}
          </span>
        ))}
      </span>
    </span>
  );
}
