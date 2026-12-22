import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Incoming } from "./types";

/** Checks Meta's X-Hub-Signature-256 header against the exact bytes received. */
export function isValidSignature(body: Buffer, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

const messageSchema = z.object({
  id: z.string(),
  from: z.string(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  interactive: z
    .object({
      button_reply: z.object({ id: z.string() }).optional(),
      list_reply: z.object({ id: z.string() }).optional(),
    })
    .optional(),
});

const payloadSchema = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            messages: z.array(messageSchema).optional(),
            statuses: z.array(z.object({ id: z.string(), status: z.string() })).optional(),
          }),
        })
      ),
    })
  ),
});

/** Types that are not something a person expects an answer to. */
const SILENT_TYPES = new Set(["reaction", "system"]);

function toIncoming(m: z.infer<typeof messageSchema>): Incoming | null {
  const base = { id: m.id, from: m.from };
  if (SILENT_TYPES.has(m.type)) return null;
  if (m.type === "text" && m.text) return { ...base, kind: "text", text: m.text.body };
  const choiceId = m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id;
  if (choiceId) return { ...base, kind: "choice", choiceId };
  return { ...base, kind: "unsupported" };
}

export function parseWebhook(body: unknown): { messages: Incoming[]; failedIds: string[] } {
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) return { messages: [], failedIds: [] };
  const values = parsed.data.entry.flatMap((e) => e.changes.map((c) => c.value));
  return {
    messages: values.flatMap((v) => v.messages ?? []).map(toIncoming).filter((m) => m !== null),
    failedIds: values.flatMap((v) => v.statuses ?? []).filter((s) => s.status === "failed").map((s) => s.id),
  };
}
