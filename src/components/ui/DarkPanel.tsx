import { Panel, type PanelProps } from "./Panel";

/** Every Panel prop except `tone`. `gap` defaults to 14 here (Studio.dc.html:60). */
export type DarkPanelProps = Omit<PanelProps, "tone">;

/**
 * The night panel, for the single most important insight on a screen (the Front Row card
 * on Today, Studio.dc.html:60-72). It sets data-surface="dark", so text-ink, text-ink-2,
 * text-chalk, border-line, the indigo header link and the focus ring switch to the values
 * that pass contrast on night. A light element inside (a paper button) keeps bg-paper and
 * text-night, which do not flip. One per screen at most.
 */
export function DarkPanel({ gap = 14, ...props }: DarkPanelProps) {
  return <Panel {...props} gap={gap} tone="night" />;
}
