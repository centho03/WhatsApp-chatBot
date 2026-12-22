import { vi } from "vitest";
import { Bot } from "../src/bot";
import { MemoryStore } from "../src/services/store";
import type { AssistantReply, Incoming, Turn } from "../src/types";

export const silentLog = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
export const USER = "250780000001";

export function setup() {
  const sent: string[] = [];
  const store = new MemoryStore();
  const channel = {
    sendText: vi.fn(async (_to: string, text: string) => void sent.push(text)),
    sendMenu: vi.fn(async (_to: string, body: string) => void sent.push(`[menu] ${body}`)),
    acknowledge: vi.fn(async () => {}),
  };
  const assistant = {
    reply: vi.fn(
      async (_message: string, _history: Turn[]): Promise<AssistantReply> => ({
        action: "answer",
        language: "en",
        text: "An answer",
      })
    ),
  };
  const agents = { notify: vi.fn(async (_customer: string, _message: string) => {}) };
  const bot = new Bot({ channel, assistant, agents, store, log: silentLog });
  let id = 0;
  const base = () => ({ id: `m${++id}`, from: USER });
  return {
    bot, store, channel, assistant, agents, sent,
    text: (text: string) => bot.handle({ ...base(), kind: "text", text } as Incoming),
    choose: (choiceId: string) => bot.handle({ ...base(), kind: "choice", choiceId }),
    media: () => bot.handle({ ...base(), kind: "unsupported" }),
  };
}
