// Fixed ids so links stay stable and the M4 database seed (supabase/seed.sql) can reuse
// the same rows. Valid v4-shaped uuids; the last block encodes the table: 1xx profiles,
// 2xx projects, 3xx project stages, 4xx items, 5xx tech packs.

export function mockId(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

export const ID = {
  aditi: mockId(101),

  project: {
    monsoon: mockId(201),
    kolam: mockId(202),
    indigo: mockId(203),
  },

  /** First stage id of each project; the seven stages follow in order. */
  stageBase: {
    monsoon: 301,
    kolam: 311,
    indigo: 321,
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
} as const;
