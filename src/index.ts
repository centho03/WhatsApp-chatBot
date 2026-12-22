import { Redis } from "ioredis";
import { createApp } from "./app";
import { Bot } from "./bot";
import { loadConfig } from "./config";
import { KnowledgeCache } from "./knowledge/cache";
import { createDriveClient, DriveSource } from "./knowledge/drive";
import { FolderSource } from "./knowledge/folder";
import { logger as log } from "./logger";
import { KeyedQueue } from "./queue";
import { GeminiAssistant } from "./services/gemini";
import { RedisStore } from "./services/store";
import { WhatsAppAgentNotifier, WhatsAppClient } from "./services/whatsapp";

const SHUTDOWN_TIMEOUT_MS = 25_000;

function main(): void {
  const config = loadConfig();

  const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 3 });
  redis.on("error", (err) => log.error({ err }, "redis error"));
  const store = new RedisStore(redis);

  const source =
    config.GOOGLE_DRIVE_FOLDER_ID && config.GOOGLE_SERVICE_ACCOUNT_JSON
      ? new DriveSource(createDriveClient(config.GOOGLE_SERVICE_ACCOUNT_JSON), config.GOOGLE_DRIVE_FOLDER_ID, log)
      : new FolderSource("knowledge");
  const knowledge = new KnowledgeCache(source, log);
  // Load early so the first customer does not wait. Failures are logged and retried on demand.
  knowledge.get().catch(() => {});

  const whatsapp = new WhatsAppClient({
    token: config.WHATSAPP_TOKEN,
    phoneNumberId: config.WHATSAPP_PHONE_NUMBER_ID,
    apiVersion: config.GRAPH_API_VERSION,
  });
  if (!config.AGENT_TEMPLATE_NAME) {
    log.warn("AGENT_TEMPLATE_NAME is not set: agent alerts only arrive within 24h of the agent messaging the bot");
  }
  const agents = new WhatsAppAgentNotifier(whatsapp, store, {
    phone: config.AGENT_WHATSAPP_NUMBER,
    template: config.AGENT_TEMPLATE_NAME
      ? { name: config.AGENT_TEMPLATE_NAME, language: config.AGENT_TEMPLATE_LANGUAGE }
      : undefined,
  });

  const assistant = new GeminiAssistant(config.GEMINI_API_KEY, [config.GEMINI_MODEL, config.GEMINI_FALLBACK_MODEL], knowledge);
  const bot = new Bot({ channel: whatsapp, assistant, agents, store, log });
  const queue = new KeyedQueue((err) => log.error({ err }, "message handling failed"));

  if (!config.WHATSAPP_APP_SECRET) log.warn("WHATSAPP_APP_SECRET is not set: webhook signatures are NOT checked");
  const app = createApp({
    bot,
    queue,
    store,
    log,
    verifyToken: config.WEBHOOK_VERIFY_TOKEN,
    appSecret: config.WHATSAPP_APP_SECRET,
  });
  const server = app.listen(config.PORT, () => log.info({ port: config.PORT }, "server started"));

  // Finish replies already in progress before a deploy replaces this process.
  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    log.info({ signal }, "shutting down");
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    server.close(async () => {
      await queue.idle();
      redis.disconnect();
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
