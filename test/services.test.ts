import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config";
import { safeError } from "../src/logger";
import { firstAvailable, parseReply, systemPrompt } from "../src/services/gemini";
import { WhatsAppAgentNotifier, WhatsAppClient } from "../src/services/whatsapp";

const ok = () => Response.json({ messages: [{ id: "wamid.out" }] });

function client(...responses: Response[]) {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => responses.shift() ?? ok());
  const whatsapp = new WhatsAppClient({
    token: "t", phoneNumberId: "42", apiVersion: "v27.0", retryDelayMs: 1, fetch: fetch as typeof globalThis.fetch,
  });
  return { fetch, whatsapp, body: (i = 0) => JSON.parse(String(fetch.mock.calls[i]![1]!.body)) };
}

describe("WhatsAppClient", () => {
  it("sends text to the configured number", async () => {
    const { whatsapp, fetch, body } = client();
    await whatsapp.sendText("250", "x".repeat(5000));
    expect(fetch.mock.calls[0]![0]).toBe("https://graph.facebook.com/v27.0/42/messages");
    expect(body().text.body).toHaveLength(4096);
  });

  it("retries server errors but not rejected requests", async () => {
    const flaky = client(new Response("", { status: 503 }), new Response("", { status: 429 }));
    await flaky.whatsapp.sendText("250", "hi");
    expect(flaky.fetch).toHaveBeenCalledTimes(3);

    const rejected = client(new Response("bad token", { status: 401 }));
    await expect(rejected.whatsapp.sendText("250", "hi")).rejects.toThrow("401: bad token");
    expect(rejected.fetch).toHaveBeenCalledTimes(1);
  });
});

describe("WhatsAppAgentNotifier", () => {
  it("uses the template when configured and records the alert", async () => {
    const { whatsapp, body } = client();
    const saveAlert = vi.fn(async () => {});
    const agents = new WhatsAppAgentNotifier(whatsapp, { saveAlert }, {
      phone: "111", template: { name: "customer_request", language: "en" },
    });
    await agents.notify("222", "line one\n\nline two");
    expect(body().template.components[0].parameters).toEqual([
      { type: "text", text: "https://wa.me/222" },
      { type: "text", text: "line one line two" },
    ]);
    expect(saveAlert).toHaveBeenCalledWith("wamid.out", "222");
  });

  it("falls back to plain text", async () => {
    const { whatsapp, body } = client();
    await new WhatsAppAgentNotifier(whatsapp, { saveAlert: async () => {} }, { phone: "111" }).notify("222", "help");
    expect(body()).toMatchObject({ to: "111", type: "text" });
  });
});

describe("Gemini reply parsing", () => {
  it("accepts valid replies and rejects everything else", () => {
    expect(parseReply('{"action":"handoff","language":"rw","text":""}').action).toBe("handoff");
    expect(() => parseReply('{"action":"answer","language":"en","text":" "}')).toThrow();
    expect(() => parseReply('{"action":"refund","language":"en","text":"x"}')).toThrow();
    expect(() => parseReply(undefined)).toThrow();
  });

  it("puts company information in the system prompt", () => {
    expect(systemPrompt({ text: "Open at 8", scannedPdfs: [] })).toContain("Open at 8");
  });
});

describe("firstAvailable", () => {
  const overloaded = Object.assign(new Error("slow"), { name: "TimeoutError" });
  const after = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(r, ms, value));

  it("leaves the backup alone when the main model is quick", async () => {
    const ask = vi.fn(async (model: string) => model);
    expect(await firstAvailable(["main", "backup"], ask, 20)).toBe("main");
    await after(40, null);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("uses whichever answers first, and cancels the other", async () => {
    const signals: AbortSignal[] = [];
    const ask = (model: string, signal: AbortSignal) => {
      signals.push(signal);
      return after(model === "main" ? 500 : 5, model);
    };
    expect(await firstAvailable(["main", "backup"], ask, 20)).toBe("backup");
    expect(signals.every((s) => s.aborted)).toBe(true);
  });

  it("still accepts a slow main model when the backup fails", async () => {
    const ask = (model: string) => (model === "main" ? after(80, model) : Promise.reject(overloaded));
    expect(await firstAvailable(["main", "backup"], ask, 10)).toBe("main");
  });

  it("gives up when all are unavailable, or at once on a real error", async () => {
    await expect(firstAvailable(["a", "b"], () => Promise.reject(overloaded), 10)).rejects.toBe(overloaded);
    const ask = vi.fn(() => Promise.reject(new Error("bad key")));
    await expect(firstAvailable(["a", "b"], ask, 10)).rejects.toThrow("bad key");
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

it("never logs credentials attached to an error", () => {
  const request = { headers: { Authorization: "Bearer TOKEN" } };
  const err = Object.assign(new Error("Drive failed"), { status: 403, config: request, response: { config: request } });
  const logged = JSON.stringify(safeError(err));
  expect(logged).toContain("Drive failed");
  expect(logged).toContain("403");
  expect(logged).not.toContain("TOKEN");
});

describe("config", () => {
  const env = {
    WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", WEBHOOK_VERIFY_TOKEN: "v",
    AGENT_WHATSAPP_NUMBER: "250780000000", REDIS_URL: "redis://x", GEMINI_API_KEY: "g",
  };
  it("applies defaults and ignores blank values", () => {
    expect(loadConfig({ ...env, NODE_ENV: "development", PORT: "", AGENT_TEMPLATE_NAME: "" })).toMatchObject({ PORT: 3000 });
  });
  it("refuses to start without an app secret unless explicitly in development", () => {
    expect(() => loadConfig({ ...env, NODE_ENV: "production" })).toThrow("WHATSAPP_APP_SECRET");
    expect(() => loadConfig(env)).toThrow("WHATSAPP_APP_SECRET");
  });
  it("lists every problem at once", () => {
    expect(() => loadConfig({})).toThrow(/WHATSAPP_TOKEN[\s\S]*GEMINI_API_KEY/);
  });
});
