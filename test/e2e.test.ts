// The whole system wired together as in production. Only the Meta and Google
// servers are replaced, by local ones that record what they receive.
import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { Bot } from "../src/bot";
import { say } from "../src/copy";
import { KnowledgeCache } from "../src/knowledge/cache";
import { FolderSource } from "../src/knowledge/folder";
import { KeyedQueue } from "../src/queue";
import { GeminiAssistant } from "../src/services/gemini";
import { MemoryStore } from "../src/services/store";
import { WhatsAppAgentNotifier, WhatsAppClient } from "../src/services/whatsapp";
import { silentLog } from "./helpers";

const SECRET = "secret";
const CUSTOMER = "250780000001";
const AGENT = "250780000099";

let google: Server;
let geminiRequests: any[] = [];
let geminiReplies: object[] = [];
let overloadedModel = "";
let hangingModel = "";

beforeAll(async () => {
  google = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    geminiRequests.push({ url: req.url, ...JSON.parse(raw) });
    res.setHeader("content-type", "application/json");
    if (hangingModel && req.url!.includes(hangingModel)) return;
    if (overloadedModel && req.url!.includes(overloadedModel)) {
      res.statusCode = 503;
      res.end(JSON.stringify({ error: { code: 503, message: "high demand", status: "UNAVAILABLE" } }));
      return;
    }
    const text = JSON.stringify(geminiReplies.shift());
    res.end(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] }));
  });
  await new Promise<void>((r) => google.listen(0, "127.0.0.1", r));
  vi.stubEnv("GOOGLE_GEMINI_BASE_URL", `http://127.0.0.1:${(google.address() as AddressInfo).port}`);
});
afterAll(() => {
  vi.unstubAllEnvs();
  google.closeAllConnections();
  google.close();
});
beforeEach(() => {
  geminiRequests = [];
  geminiReplies = [];
  overloadedModel = "";
  hangingModel = "";
});

function start() {
  const outbox: any[] = [];
  const metaFetch = (async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (body.to) outbox.push(body);
    return Response.json({ messages: [{ id: `wamid.out${outbox.length}` }] });
  }) as typeof fetch;

  const store = new MemoryStore();
  const whatsapp = new WhatsAppClient({ token: "t", phoneNumberId: "1", apiVersion: "v27.0", fetch: metaFetch });
  const bot = new Bot({
    channel: whatsapp,
    assistant: new GeminiAssistant("key", ["test-model", "backup-model"], new KnowledgeCache(new FolderSource("knowledge"), silentLog), 1_500),
    agents: new WhatsAppAgentNotifier(whatsapp, store, { phone: AGENT }),
    store,
    log: silentLog,
  });
  const queue = new KeyedQueue((err) => { throw err; });
  const app = createApp({ bot, queue, store, log: silentLog, verifyToken: "v", appSecret: SECRET });

  const deliver = async (value: object) => {
    const body = JSON.stringify({ entry: [{ changes: [{ value }] }] });
    const signature = `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`;
    await request(app).post("/webhook").set("Content-Type", "application/json")
      .set("X-Hub-Signature-256", signature).send(body).expect(200);
    await queue.idle();
  };
  let id = 0;
  const customerSays = (body: string) =>
    deliver({ messages: [{ id: `in${++id}`, from: CUSTOMER, type: "text", text: { body } }] });
  return { outbox, deliver, customerSays };
}

it("answers from the documents and remembers the conversation", async () => {
  const { outbox, customerSays } = start();
  geminiReplies = [
    { action: "answer", language: "en", text: "From 1,200,000 RWF." },
    { action: "answer", language: "en", text: "Two weeks." },
  ];
  await customerSays("How much is a safety audit?");
  await customerSays("and how long does it take?");

  expect(outbox.map((m) => m.type)).toEqual(["interactive", "text", "text"]);
  expect(outbox[2]).toMatchObject({ to: CUSTOMER, text: { body: "Two weeks." } });

  const [first, second] = geminiRequests;
  expect(first.url).toContain("test-model:generateContent");
  expect(JSON.stringify(first.systemInstruction)).toContain("Mine safety audit");
  expect(first.generationConfig.responseJsonSchema.required).toEqual(["action", "language", "text"]);
  expect(second.contents.map((c: any) => c.parts[0].text)).toEqual([
    "How much is a safety audit?", "From 1,200,000 RWF.", "and how long does it take?",
  ]);
});

it("hands over to the agent, then corrects itself if the alert is undelivered", async () => {
  const { outbox, deliver, customerSays } = start();
  geminiReplies = [{ action: "handoff", language: "rw", text: "" }];
  await customerSays("Mukodesha imashini zicukura?");

  const alert = outbox.findIndex((m) => m.to === AGENT);
  expect(outbox[alert].text.body).toContain(`https://wa.me/${CUSTOMER}`);
  expect(outbox.at(-1)).toMatchObject({ to: CUSTOMER, text: { body: say("handoffUnknown", "rw") } });

  await deliver({ statuses: [{ id: `wamid.out${alert + 1}`, status: "failed" }] });
  expect(outbox.at(-1)).toMatchObject({ to: CUSTOMER, text: { body: say("handoffFailed", "rw") } });
});

it("switches to the backup model when the main one is overloaded", async () => {
  const { outbox, customerSays } = start();
  overloadedModel = "test-model";
  geminiReplies = [{ action: "answer", language: "en", text: "Still here." }];
  await customerSays("Are you open today?");
  expect(outbox.at(-1)).toMatchObject({ to: CUSTOMER, text: { body: "Still here." } });
  expect(geminiRequests.at(-1).url).toContain("backup-model");
});

it("switches to the backup model when the main one does not respond", async () => {
  const { outbox, customerSays } = start();
  hangingModel = "test-model";
  geminiReplies = [{ action: "answer", language: "en", text: "Still here." }];
  await customerSays("Are you open today?");
  expect(outbox.at(-1)).toMatchObject({ to: CUSTOMER, text: { body: "Still here." } });
});
