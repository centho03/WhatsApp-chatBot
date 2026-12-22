// Talk to the bot in your terminal. Needs only GEMINI_API_KEY: no WhatsApp, Redis or Drive.
import { createInterface } from "node:readline/promises";
import { Bot } from "../src/bot";
import { menu } from "../src/business";
import { KnowledgeCache } from "../src/knowledge/cache";
import { FolderSource } from "../src/knowledge/folder";
import { GeminiAssistant } from "../src/services/gemini";
import { MemoryStore } from "../src/services/store";
import type { Channel } from "../src/types";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("Set GEMINI_API_KEY in .env first (free at https://aistudio.google.com).");
  process.exit(1);
}

const print = (text: string) => console.log(`\n🤖 ${text}\n`);
const log = { debug() {}, info() {}, warn: console.warn, error: console.error };

const channel: Channel = {
  sendText: async (_to, text) => print(text),
  sendMenu: async (_to, body, _button, rows) =>
    print(`${body}\n${rows.map((r, i) => `   ${i + 1}. ${r.title}`).join("\n")}`),
  acknowledge: async () => {},
};

const knowledge = new KnowledgeCache(new FolderSource("knowledge"), log);
const bot = new Bot({
  channel,
  assistant: new GeminiAssistant(apiKey, [process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"], knowledge),
  agents: { notify: async (_customer, message) => console.log(`\n🔔 [agent alert] ${message}`) },
  store: new MemoryStore(),
  log,
});

console.log("Type a message, a menu number, or Ctrl+D to quit.\n");
const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
let id = 0;
rl.prompt();
for await (const line of rl) {
  const choice = /^\d$/.test(line.trim()) ? menu[Number(line) - 1] : undefined;
  const base = { id: String(++id), from: "250780000000" };
  await bot.handle(choice ? { ...base, kind: "choice", choiceId: choice.id } : { ...base, kind: "text", text: line });
  rl.prompt();
}
