import { describe, expect, it } from "vitest";
import { firstName, greetingFor, shortDate } from "./dates";

describe("shortDate", () => {
  it("writes a calendar date as the mockups do", () => {
    expect(shortDate("2026-10-14")).toBe("Oct 14");
    expect(shortDate("2027-01-01")).toBe("Jan 1");
  });
});

describe("greetingFor", () => {
  it("reads the hour in India by default", () => {
    // 02:30 UTC is 08:00 in Kolkata.
    expect(greetingFor(new Date("2026-09-30T02:30:00Z"))).toBe("Good morning");
    // 08:00 UTC is 13:30 in Kolkata.
    expect(greetingFor(new Date("2026-09-30T08:00:00Z"))).toBe("Good afternoon");
    // 14:00 UTC is 19:30 in Kolkata.
    expect(greetingFor(new Date("2026-09-30T14:00:00Z"))).toBe("Good evening");
    // 21:00 UTC is 02:30 in Kolkata: still evening, not morning.
    expect(greetingFor(new Date("2026-09-30T21:00:00Z"))).toBe("Good evening");
  });

  it("switches exactly at 5, 12 and 17", () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 8, 30, hour, 0));
    expect(greetingFor(at(4), "UTC")).toBe("Good evening");
    expect(greetingFor(at(5), "UTC")).toBe("Good morning");
    expect(greetingFor(at(11), "UTC")).toBe("Good morning");
    expect(greetingFor(at(12), "UTC")).toBe("Good afternoon");
    expect(greetingFor(at(16), "UTC")).toBe("Good afternoon");
    expect(greetingFor(at(17), "UTC")).toBe("Good evening");
  });
});

describe("firstName", () => {
  it("takes the first word", () => {
    expect(firstName("Aditi Rao")).toBe("Aditi");
    expect(firstName("  Rhea D'Souza ")).toBe("Rhea");
  });
});
