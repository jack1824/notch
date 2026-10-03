import type { CalendarEntry, GeneratedAsset } from "../types";
import { ID, mockId } from "./ids";

// Studio rows from the mockups beyond the core ones: Coming up's calendar entries
// (Studio.dc.html:103-112), seeded into the local store's tables (src/lib/store/seed.ts).
// Ids: 6xx calendar entries, 7xx generated assets.
//
// Round 3 removed the display-only mock content (Front Row analytics, insights, This week,
// Someday, Opportunities, stage summaries, item sketches): the screens read real rows, and the
// prototype students' Front Row reads the sample visits in ./events.ts. The two demo assets
// (701, 702) went too: they could never finish (store step 5).

export const calendarEntries: CalendarEntry[] = [
  {
    id: mockId(601),
    owner_id: ID.aditi,
    date: "2026-10-14",
    title: "Jury, graduation collection",
    kind: "personal",
  },
  {
    id: mockId(602),
    owner_id: ID.aditi,
    date: "2026-10-20",
    title: "Tech pack submission, look 3",
    kind: "personal",
  },
  // Industry dates without a confirmed date stay "[date]" (SCREENS.md §4).
  { id: mockId(603), owner_id: ID.aditi, date: null, title: "Lakmé Fashion Week", kind: "industry" },
  {
    id: mockId(604),
    owner_id: ID.aditi,
    date: null,
    title: "Sustainable design competition closes",
    kind: "industry",
  },
];

/** Generated assets in the seed: none. Real ones come from the motion ad tool. */
export const generatedAssets: GeneratedAsset[] = [];
