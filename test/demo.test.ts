import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createDemoApp } from "../src/demo/app";
import { DailyLimits } from "../src/demo/limits";
import type { AssistantReply } from "../src/types";
import { silentLog } from "./helpers";

function setup({ perVisitor = 5, overall = 100 } = {}) {
  const assistant = {
    reply: vi.fn(async (): Promise<AssistantReply> => ({ action: "answer", language: "en", text: "An answer" })),
  };
  const app = createDemoApp({
    assistant,
    limits: new DailyLimits(perVisitor, overall),
    documents: async () => [{ name: "a.md", text: "Open at 8", scannedPdf: "secret" }],
    log: silentLog,
    publicDir: "public",
    proxies: 1,
  });
  const session = randomUUID();
  const chat = (body: object, ip = "1.1.1.1") =>
    request(app).post("/api/chat").set("X-Forwarded-For", ip).send({ session, ...body });
  return { app, assistant, chat };
}

describe("demo chat", () => {
  it("opens with the menu without using a question", async () => {
    const { chat, assistant } = setup();
    const { body } = await chat({ text: "menu" });
    expect(body.events).toHaveLength(1);
    expect(body.events[0].type).toBe("menu");
    expect(body.remaining).toBe(5);
    expect(assistant.reply).not.toHaveBeenCalled();
  });

  it("shows the answer and how it was decided", async () => {
    const { chat } = setup();
    await chat({ text: "menu" });
    const { body } = await chat({ text: "How much?" });
    expect(body.events).toEqual([{ type: "text", text: "An answer" }]);
    expect(body.decision).toMatchObject({ action: "answer", language: "en" });
    expect(body.remaining).toBe(4);
  });

  it("shows the agent's alert on handoff", async () => {
    const { chat, assistant } = setup();
    await chat({ text: "menu" });
    assistant.reply.mockResolvedValueOnce({ action: "handoff", language: "en", text: "" });
    const { body } = await chat({ text: "Rent an excavator?" });
    expect(body.events[0]).toEqual({ type: "alert", text: "Rent an excavator?" });
  });

  it("stops asking the model at the visitor limit, but the menu still works", async () => {
    const { chat, assistant } = setup({ perVisitor: 1 });
    await chat({ text: "menu" });
    await chat({ text: "one" });
    silentLog.error.mockClear();
    const { body } = await chat({ text: "two" });
    expect(silentLog.error).not.toHaveBeenCalled();
    expect(body.limit).toBe("visitor");
    expect(assistant.reply).toHaveBeenCalledTimes(1);
    const fixed = await chat({ choice: "FAQ_PRICING" });
    expect(fixed.body.events[0].text).toContain("50,000 RWF");
  });

  it("caps all visitors together, and a new session does not reset the limit", async () => {
    const { chat } = setup({ perVisitor: 1, overall: 2 });
    await chat({ text: "q" }, "1.1.1.1");
    expect((await chat({ text: "q", session: randomUUID() }, "1.1.1.1")).body.limit).toBe("visitor");
    await chat({ text: "q" }, "2.2.2.2");
    expect((await chat({ text: "q" }, "3.3.3.3")).body.limit).toBe("everyone");
  });

  it("rejects malformed requests", async () => {
    const { chat } = setup();
    await chat({}).expect(400);
    await chat({ text: "a", choice: "b" }).expect(400);
    await chat({ session: "nope", text: "a" }).expect(400);
    await chat({ text: "x".repeat(1_001) }).expect(400);
  });

  it("handles one message at a time per session", async () => {
    const { chat, assistant } = setup();
    let finish!: (reply: AssistantReply) => void;
    assistant.reply.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = chat({ text: "slow" }).then((r) => r.status);
    await vi.waitFor(() => expect(assistant.reply).toHaveBeenCalled());
    await chat({ text: "fast" }).expect(409);
    finish({ action: "answer", language: "en", text: "done" });
    expect(await first).toBe(200);
  });
});

it("limits reset the next day", () => {
  let now = new Date("2026-01-01T23:00:00Z");
  const limits = new DailyLimits(1, 10, () => now);
  expect(limits.take("a")).toBeNull();
  expect(limits.take("a")).toBe("visitor");
  now = new Date("2026-01-02T00:01:00Z");
  expect(limits.take("a")).toBeNull();
});

it("serves the page with a strict policy, and only document text", async () => {
  const { app } = setup();
  const page = await request(app).get("/").expect(200);
  expect(page.headers["content-security-policy"]).toContain("default-src 'self'");
  const info = await request(app).get("/api/info").expect(200);
  expect(info.body.documents).toEqual([{ name: "a.md", text: "Open at 8" }]);
});

it("limits rapid requests per visitor", async () => {
  const { app } = setup();
  const hit = (ip: string) => request(app).get("/api/info").set("X-Forwarded-For", ip);
  for (let i = 0; i < 60; i++) await hit("9.9.9.9").expect(200);
  await hit("9.9.9.9").expect(429);
  await hit("8.8.8.8").expect(200);
});
