import { createHmac } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { KeyedQueue } from "../src/queue";
import { silentLog } from "./helpers";

const SECRET = "app-secret";
const sign = (body: string, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

const payload = (value: object) => JSON.stringify({ entry: [{ changes: [{ value }] }] });
const textMessage = { id: "wamid.1", from: "250780000001", type: "text", text: { body: "Muraho 👋" } };

function setup() {
  const bot = { handle: vi.fn(async () => {}), handleFailedDelivery: vi.fn(async () => {}) };
  const queue = new KeyedQueue(() => {});
  const store = { ping: vi.fn(async () => {}) };
  const app = createApp({ bot, queue, store, log: silentLog, verifyToken: "verify", appSecret: SECRET });
  const post = (body: string, signature?: string) => {
    const req = request(app).post("/webhook").set("Content-Type", "application/json");
    if (signature) req.set("X-Hub-Signature-256", signature);
    return req.send(body);
  };
  return { app, bot, queue, store, post };
}

describe("webhook verification", () => {
  it("echoes the challenge only for the right token", async () => {
    const { app } = setup();
    const query = { "hub.mode": "subscribe", "hub.challenge": "123" };
    const ok = await request(app).get("/webhook").query({ ...query, "hub.verify_token": "verify" });
    expect(ok.text).toBe("123");
    await request(app).get("/webhook").query({ ...query, "hub.verify_token": "nope" }).expect(403);
  });
});

describe("incoming webhooks", () => {
  it("accepts a correctly signed message", async () => {
    const { bot, queue, post } = setup();
    const body = payload({ messages: [textMessage] });
    await post(body, sign(body)).expect(200);
    await queue.idle();
    expect(bot.handle).toHaveBeenCalledWith({
      id: "wamid.1", from: "250780000001", kind: "text", text: "Muraho 👋",
    });
  });

  it("rejects missing, wrong and tampered signatures", async () => {
    const { bot, post } = setup();
    const body = payload({ messages: [textMessage] });
    await post(body).expect(401);
    await post(body, sign(body, "other-secret")).expect(401);
    await post(body.replace("Muraho", "Changed"), sign(body)).expect(401);
    expect(bot.handle).not.toHaveBeenCalled();
  });

  it("maps list taps, media and reactions", async () => {
    const { bot, queue, post } = setup();
    const body = payload({
      messages: [
        { id: "1", from: "1", type: "interactive", interactive: { type: "list_reply", list_reply: { id: "FAQ", title: "x" } } },
        { id: "2", from: "1", type: "audio", audio: { id: "a" } },
        { id: "3", from: "1", type: "reaction", reaction: { emoji: "👍" } },
      ],
    });
    await post(body, sign(body)).expect(200);
    await queue.idle();
    expect(bot.handle.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
      { id: "1", from: "1", kind: "choice", choiceId: "FAQ" },
      { id: "2", from: "1", kind: "unsupported" },
    ]);
  });

  it("forwards only failed delivery statuses", async () => {
    const { bot, queue, post } = setup();
    const body = payload({ statuses: [{ id: "a", status: "delivered" }, { id: "b", status: "failed" }] });
    await post(body, sign(body)).expect(200);
    await queue.idle();
    expect(bot.handleFailedDelivery.mock.calls).toEqual([["b"]]);
  });

  it("survives malformed input", async () => {
    const { post } = setup();
    await post("{oops", sign("{oops")).expect(400);
    await post('{"entry":"?"}', sign('{"entry":"?"}')).expect(200);
    const huge = "x".repeat(2_000_000);
    await post(huge, sign(huge)).expect(413);
  });
});

it("reports readiness from the store", async () => {
  const { app, store } = setup();
  await request(app).get("/health").expect(200);
  await request(app).get("/ready").expect(200);
  store.ping.mockRejectedValueOnce(new Error("down"));
  await request(app).get("/ready").expect(503);
});

it("queue keeps per-user order and survives errors", async () => {
  const onError = vi.fn();
  const queue = new KeyedQueue(onError);
  const done: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  queue.add("a", async () => { await gate; done.push("a1"); throw new Error("x"); });
  queue.add("a", async () => void done.push("a2"));
  queue.add("b", async () => { done.push("b1"); release(); });
  await queue.idle();
  expect(done).toEqual(["b1", "a1", "a2"]);
  expect(onError).toHaveBeenCalledTimes(1);
});
