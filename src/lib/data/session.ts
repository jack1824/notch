import { redirect } from "next/navigation";
import { readTables } from "../store/db";
import type { Tables } from "../store/tables";
import type { Profile } from "../types";
import { currentStudentUsername, instancePersona, personaCookie } from "./persona";

// The signed-in student, for every data view (a development persona until M4,
// src/lib/data/persona.ts): any profile in the store.

/**
 * The student with this username; else this server's default student (NOTCH_DEFAULT_PERSONA);
 * else the store's first student. Throws only for a store with no students at all.
 */
export function studentOf(t: Tables, username: string): Profile {
  const fallback = instancePersona();
  const profile =
    t.profiles.find((candidate) => candidate.username === username) ??
    (fallback ? t.profiles.find((candidate) => candidate.username === fallback) : undefined) ??
    t.profiles[0];
  if (!profile) throw new Error("The store has no student profiles");
  return profile;
}

/**
 * The tables as stored now, and the signed-in student. A persona cookie that names nobody
 * ("Sign out" on /dev, or a student the store no longer has) sends the browser to onboarding,
 * as someone new; without a cookie the default student is shown, read only (persona.ts).
 */
export async function studioSession(): Promise<{ t: Tables; owner: Profile }> {
  const [t, username, cookie] = await Promise.all([readTables(), currentStudentUsername(), personaCookie()]);
  if (cookie !== undefined && !t.profiles.some((profile) => profile.username === cookie)) redirect("/onboarding");
  return { t, owner: studentOf(t, username) };
}
