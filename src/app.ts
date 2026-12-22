import express, { type ErrorRequestHandler, type Express } from "express";
import type { Bot } from "./bot";
import type { Logger } from "./logger";
import type { KeyedQueue } from "./queue";
import type { Store } from "./types";
import { isValidSignature, parseWebhook } from "./webhook";

export interface AppDeps {
  bot: Pick<Bot, "handle" | "handleFailedDelivery">;
  queue: KeyedQueue;
  store: Pick<Store, "ping">;
  log: Logger;
  verifyToken: string;
  /** When absent (local development only), signatures are not checked. */
  appSecret?: string;
}

export function createApp({ bot, queue, store, log, verifyToken, appSecret }: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");

  // Meta calls this once when the webhook URL is registered.
  app.get("/webhook", (req, res) => {
    const { "hub.mode": mode, "hub.verify_token": token, "hub.challenge": challenge } = req.query;
    if (mode === "subscribe" && token === verifyToken && typeof challenge === "string") {
      res.type("text/plain").send(challenge);
    } else {
      res.sendStatus(403);
    }
  });

  // The signature covers the raw bytes, so the body must not be parsed first.
  app.post("/webhook", express.raw({ type: () => true, limit: "1mb" }), (req, res) => {
    const body: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (appSecret && !isValidSignature(body, req.get("x-hub-signature-256"), appSecret)) {
      log.warn("rejected webhook with invalid signature");
      res.sendStatus(401);
      return;
    }

    let json: unknown;
    try {
      json = JSON.parse(body.toString("utf8"));
    } catch {
      res.sendStatus(400);
      return;
    }

    // Reply before doing the work: Meta retries webhooks that are slow to answer.
    const { messages, failedIds } = parseWebhook(json);
    res.sendStatus(200);
    for (const message of messages) queue.add(message.from, () => bot.handle(message));
    for (const id of failedIds) queue.add(`status:${id}`, () => bot.handleFailedDelivery(id));
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/ready", async (_req, res) => {
    try {
      await store.ping();
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (status >= 500) log.error({ err }, "request failed");
    res.sendStatus(status);
  };
  app.use(onError);

  return app;
}
