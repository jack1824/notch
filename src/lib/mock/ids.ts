// Fixed ids so links stay stable and the M4 database seed (supabase/seed.sql) can reuse
// the same rows. Valid v4-shaped uuids; the last block encodes the table: 1xx profiles,
// 2xx projects, 3xx project stages, 4xx items, 5xx tech packs, 6xx calendar entries, 7xx
// generated assets, 8xx the toolkit rows (src/lib/mock/toolkit.ts).

export function mockId(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

export const ID = {
  aditi: mockId(101),

  project: {
    monsoon: mockId(201),
    kolam: mockId(202),
  },

  /** First stage id of each project; the seven stages follow in order. */
  stageBase: {
    monsoon: 301,
    kolam: 311,
  },

  item: {
    ajrakh: mockId(401),
    lateriteWall: mockId(402),
    monsoonSky: mockId(403),
    sketchbookScan: mockId(404),
    instagramShare: mockId(405),
    koraSwatch: mockId(406),
    bagruNote: mockId(407),
    denimShare: mockId(408),
    mossBoard: mockId(409),
    kolamThreshold: mockId(410),
    turmericYarn: mockId(411),
    workwearBoard: mockId(412),
    monsoonFinal: mockId(413),
  },

  techPack: {
    monsoonLook3: mockId(501),
  },

  /** The toolkit's demo rows (step 3): Aditi's textile tools, Kabir's fashion tools. */
  toolkit: {
    bagruRepeat: mockId(801),
    lateriteColorway: mockId(802),
    koraTwill: mockId(803),
    madderSample: mockId(804),
    koraSample: mockId(805),
    dabuStudy: mockId(806),
    denim: mockId(811),
    denim10oz: mockId(812),
    chambray: mockId(813),
    unbleached: mockId(814),
    buttons: mockId(815),
    choreCoatFit1: mockId(821),
    choreCoatFit2: mockId(822),
  },
} as const;
