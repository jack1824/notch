import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import { allowanceView } from "@/lib/ai-server/allowance";
import { fromNotchPage, simulationOf } from "@/lib/ai-server/guard";
import { FORBIDDEN, type AllowanceView } from "@/lib/ai-server/reply";
import { readTables } from "@/lib/store/db";

// The month's Assistant allowance for the drawer's header ("62 of 100 left this month",
// Assistant.dc.html:84; docs/BRANCH_AI_PLAN.md §7.4), and whether the Assistant is on. Read
// only; every action route answers the allowance after it too. AI_MONTHLY_FREE_ACTIONS sets
// the limit; the month is Asia/Kolkata's.

export async function GET(request: Request): Promise<Response> {
  if (!fromNotchPage(request)) {
    return Response.json({ ok: false, message: FORBIDDEN }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const simulation = simulationOf(request, process.env);
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  const owner = studentOf(t, username);
  const allowance: AllowanceView = allowanceView(
    t,
    owner.id,
    process.env,
    new Date(),
    simulation === "off" || simulation === "allowance" ? simulation : null,
  );
  return Response.json({ ok: true, allowance }, { headers: { "Cache-Control": "no-store" } });
}
