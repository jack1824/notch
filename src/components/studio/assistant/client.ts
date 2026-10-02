import { TRY_AGAIN, type AllowanceView, type AssistantReply } from "@/lib/ai-server/reply";

// The drawer's calls to the Assistant's routes (src/app/api/ai/<capability>/route.ts). Same
// origin, JSON in and out; a request that never arrives (offline, the server gone) answers
// like a provider failure, so the card says "That did not work. Try again."

export type AssistantPath = "writing" | "brief_decoder" | "mock_jury" | "provocations";

export async function callAssistant<O>(path: AssistantPath, body: unknown, signal?: AbortSignal): Promise<AssistantReply<O>> {
  try {
    const response = await fetch(`/api/ai/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const reply = (await response.json()) as AssistantReply<O>;
    if (typeof reply?.ok !== "boolean") throw new Error("Not an Assistant reply");
    return reply;
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ok: false, failure: "unavailable", message: TRY_AGAIN, allowance: null };
  }
}

/** The month's allowance and whether the Assistant is on; null when it cannot be read. */
export async function fetchAllowance(signal?: AbortSignal): Promise<AllowanceView | null> {
  try {
    const response = await fetch("/api/ai/allowance", { signal, cache: "no-store" });
    if (!response.ok) return null;
    const body = (await response.json()) as { ok: boolean; allowance?: AllowanceView };
    return body.ok && body.allowance ? body.allowance : null;
  } catch {
    return null;
  }
}
