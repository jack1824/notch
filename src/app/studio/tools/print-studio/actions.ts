"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { sendPrintExport } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";

// "Send to a print partner" in Print Studio (docs/SCREENS.md §26: "Each send is recorded in
// print_exports"). The file is saved first (the export route beside this file records the
// export); a send records which partner it went to and when. A bracketed placeholder partner
// is recorded as no partner (sendPrintExport), and a second send of the same file is a row of
// its own. The message itself leaves through WhatsApp or the mail app: no ordering or payment
// in the app.

const Send = z.object({
  exportId: z.string().min(1).max(64),
  partnerId: z.string().min(1).max(64).nullable(),
});

export async function recordPrintSend(input: z.input<typeof Send>): Promise<ActionResult<{ id: string; sentAt: string }>> {
  const parsed = Send.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in that send was not valid." };
  const { exportId, partnerId } = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const row = sendPrintExport(t, owner, exportId, partnerId, ctx);
    return { id: row.id, sentAt: row.sent_at ?? ctx.now };
  });
}
