import { describe, expect, it } from "vitest";
import { addDays, bucketIndex, bucketLabels, studioDay, windowOf } from "./periods";

const NOW = new Date("2026-10-03T06:00:00Z"); // 11:30 IST, a Saturday

describe("periods", () => {
  it("reads days in Asia/Kolkata", () => {
    expect(studioDay("2026-10-02T18:00:00Z")).toBe("2026-10-02"); // 23:30 IST
    expect(studioDay("2026-10-02T19:00:00Z")).toBe("2026-10-03"); // 00:30 IST
    expect(addDays("2026-10-01", -1)).toBe("2026-09-30");
  });

  it("buckets 7 and 30 days, the last one today", () => {
    const week = windowOf("7d", NOW);
    expect(week.starts).toHaveLength(7);
    expect(week.last).toBe("2026-10-03");
    expect(week.starts[6]).toBe("2026-10-03");
    expect(bucketIndex("2026-10-02T18:00:00Z", week)).toBe(5);
    expect(bucketIndex("2026-10-02T19:00:00Z", week)).toBe(6);
    expect(bucketIndex("2026-09-26T12:00:00Z", week)).toBe(-1);
    expect(windowOf("30d", NOW).starts).toHaveLength(30);
    expect(bucketLabels(week)[6]).toBe("Oct 3");
  });

  it("buckets the season as 26 weeks starting on Monday, the last holding today", () => {
    const season = windowOf("season", NOW);
    expect(season.starts).toHaveLength(26);
    expect(season.starts[25]).toBe("2026-09-28"); // Monday
    expect(new Date(`${season.starts[0]}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(bucketIndex("2026-10-03T05:00:00Z", season)).toBe(25);
    expect(bucketIndex("2026-09-27T12:00:00Z", season)).toBe(24);
    expect(bucketLabels(season)[25]).toBe("Week of Sep 28");
    expect(bucketIndex("not a date", season)).toBe(-1);
  });
});
