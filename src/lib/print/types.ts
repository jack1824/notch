import type { PreflightCheck } from "../preflight/types";
import type { Timestamp, UUID } from "../types";
import type { PresetId } from "./presets";

// Print Studio records (docs/BRANCH_AI_PLAN.md §6.3, milestone N6), 1:1 with
// docs/DATA_MODEL.md "print_partners" and "print_exports", snake_case like src/lib/types.ts.

export type PartnerType = "textile" | "paper";

/** print_partners.contact jsonb: "WhatsApp, email, address". */
export interface PartnerContact {
  /** Full international number, e.g. "+91 98400 00000"; only the digits are used in links. */
  whatsapp?: string;
  email?: string;
  address?: string;
}

/** One row of `print_partners`. Any logged-in student can read them; only admins write. */
export interface PrintPartner {
  id: UUID;
  name: string;
  /** Chennai first (the pilot). */
  city: string;
  type: PartnerType;
  /** Short service notes shown under the name: "from 1 m", "A3 to A0", "pickup or delivery". */
  services: string[];
  contact: PartnerContact;
  notes: string | null;
  active: boolean;
}

/** One row of `print_exports`: every export, and every send to a partner, to learn what students print. */
export interface PrintExport {
  id: UUID;
  owner_id: UUID;
  project_id: UUID | null;
  preset: PresetId;
  source_item_id: UUID;
  /** The print check results when it was exported (src/lib/preflight). */
  preflight: PreflightCheck[];
  storage_path: string;
  partner_id: UUID | null;
  sent_at: Timestamp | null;
  created_at: Timestamp;
}
