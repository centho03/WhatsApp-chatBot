// The public web demo. Needs only GEMINI_API_KEY: no WhatsApp account or Redis.
import { z } from "zod";
import { createDemoApp } from "./demo/app";
import { DailyLimits } from "./demo/limits";
import { KnowledgeCache } from "./knowledge/cache";
import { FolderSource } from "./knowledge/folder";
import { logger as log } from "./logger";
import { GeminiAssistant } from "./services/gemini";

const count = z.coerce.number().int().nonnegative();
const parsed = z
  .object({
    GEMINI_API_KEY: z.string().trim().min(1),
    GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
    GEMINI_FALLBACK_MODEL: z.string().default("gemini-3.1-flash-lite"),
    PORT: count.default(3000),
    DEMO_QUESTIONS_PER_VISITOR: count.default(20),
    DEMO_QUESTIONS_PER_DAY: count.default(300),
    DEMO_PROXIES: count.default(1),
    DEMO_SOURCE_URL: z.url({ protocol: /^https$/ }).optional(),
  })
  .safeParse(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v?.trim())));

if (!parsed.success) {
  console.error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}
const config = parsed.data;

const source = new FolderSource("knowledge");
const knowledge = new KnowledgeCache(source, log);
const documents = source.load();

const app = createDemoApp({
  assistant: new GeminiAssistant(config.GEMINI_API_KEY, [config.GEMINI_MODEL, config.GEMINI_FALLBACK_MODEL], knowledge),
  limits: new DailyLimits(config.DEMO_QUESTIONS_PER_VISITOR, config.DEMO_QUESTIONS_PER_DAY),
  documents: () => documents,
  log,
  publicDir: "public",
  sourceUrl: config.DEMO_SOURCE_URL,
  proxies: config.DEMO_PROXIES,
});
const server = app.listen(config.PORT, () => log.info({ port: config.PORT }, "demo started"));

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 25_000).unref();
  });
}
