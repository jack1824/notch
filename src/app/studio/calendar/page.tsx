import type { Metadata } from "next";
import { connection } from "next/server";
import { CalendarScreen } from "@/components/studio/calendar/CalendarScreen";
import { getCalendar } from "@/lib/data/coming-up";

export const metadata: Metadata = { title: "Calendar" };

/**
 * The Calendar (docs/SCREENS.md §4): the student's dates, added, edited and removed here or
 * from Today's Coming up (src/app/studio/calendar-actions.ts), and their projects' due dates.
 */
export default async function CalendarPage() {
  // "Today" moves with the clock, so the page is never prerendered.
  await connection();
  const calendar = await getCalendar();
  return <CalendarScreen calendar={calendar} />;
}
