import { Panel, type PanelProps } from "./Panel";

/** Every Panel prop except `tone`. `gap` defaults to 14 here (Studio.dc.html:60). */
export type DarkPanelProps = Omit<PanelProps, "tone">;

/**
 * The night panel, for the single most important insight on a screen (the Front Row card
 * on Today, Studio.dc.html:60-72). It sets data-surface="dark", so text-ink, text-ink-2,
 * text-chalk, border-line, the indigo header link and the focus ring switch to the values
 * that pass contrast on night. Actions inside use Button variant="onDark" (the light pill,
 * Studio.dc.html:66) or "onDarkOutline". Any other light element inside, such as a chip or
 * a swatch card, sets data-surface="light" to get light-surface colors back. One per
 * screen at most.
 */
export function DarkPanel({ gap = 14, ...props }: DarkPanelProps) {
  return <Panel {...props} gap={gap} tone="night" />;
}
