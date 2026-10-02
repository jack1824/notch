"use server";

import { revalidatePath } from "next/cache";
import { resetStore } from "@/lib/store/db";

// The /dev page's "Reset data": throws away every change made in the Studio and starts the
// local store again from the seed (the mock data). Uploaded files stay on disk under
// .data/uploads; nothing refers to them any more. Development only, like the page.

export async function resetData(): Promise<void> {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    throw new Error("Reset data is only available in development.");
  }
  await resetStore();
  revalidatePath("/", "layout");
}
