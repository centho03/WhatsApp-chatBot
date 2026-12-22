import { randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import express, { type ErrorRequestHandler, type Express } from "express";
import { z } from "zod";
import { Bot } from "../bot";
import type { KnowledgeDocument } from "../knowledge/types";
import type { Logger } from "../logger";
import { MemoryStore } from "../services/store";
import type { Assistant, AssistantReply, MenuRow } from "../types";
import type { DailyLimits, LimitReached } from "./limits";

const SESSION_IDLE_MS = 60 * 60_000;
const MAX_SESSIONS = 1_000;
const MAX_REQUESTS_PER_MINUTE = 60;

/** What the page shows, in the order it happened. */
type DemoEvent =
  | { type: "text"; text: string }
  | { type: "menu"; text: string; rows: MenuRow[] }
  | { type: "alert"; text: string };

interface Exchange {
  visitor: string;
  events: DemoEvent[];
  /** Set only when the model was asked. */
  decision?: Pick<AssistantReply, "action" | "language"> & { ms: number };
  limit?: LimitReached;
}

interface DemoSession {
  bot: Bot;
  lastUsed: number;
  current: Exchange | null;
}

export interface DemoDeps {
  assistant: Assistant;
  limits: DailyLimits;
  documents: () => Promise<KnowledgeDocument[]>;
  log: Logger;
  publicDir: string;
  sourceUrl?: string;
  /** Number of reverse proxies in front of the server, used to find the visitor's IP. */
  proxies: number;
}

const requestSchema = z
  .object({ session: z.uuid(), text: z.string().max(1_000).optional(), choice: z.string().max(50).optional() })
  .refine((r) => (r.text === undefined) !== (r.choice === undefined));

/** A public web page around the same Bot that runs behind WhatsApp. */
export function createDemoApp(deps: DemoDeps): Express {
  const { assistant, limits, log } = deps;
  // Oldest first: a Map keeps insertion order, and sessions are re-inserted on use.
  const sessions = new Map<string, DemoSession>();

  function openSession(id: string): DemoSession {
    let session = sessions.get(id);
    session ??= createSession();
    sessions.delete(id);
    sessions.set(id, session);
    session.lastUsed = Date.now();
    for (const [oldId, old] of sessions) {
      if (sessions.size <= MAX_SESSIONS && Date.now() - old.lastUsed < SESSION_IDLE_MS) break;
      sessions.delete(oldId);
    }
    return session;
  }

  function createSession(): DemoSession {
    const show = (event: DemoEvent) => void session.current?.events.push(event);
    const limitedAssistant: Assistant = {
      async reply(message, history) {
        const exchange = session.current!;
        const limit = limits.take(exchange.visitor);
        if (limit) {
          exchange.limit = limit;
          throw new Error(`Demo limit reached: ${limit}`);
        }
        const started = Date.now();
        const reply = await assistant.reply(message, history);
        exchange.decision = { action: reply.action, language: reply.language, ms: Date.now() - started };
        return reply;
      },
    };
    // Reaching the limit is expected, so it does not belong in the error log.
    const sessionLog: Logger = Object.create(log, {
      error: { value: (details: object, message: string) => session.current?.limit || log.error(details, message) },
    });
    const session: DemoSession = {
      lastUsed: 0,
      current: null,
      bot: new Bot({
        channel: {
          sendText: async (_to, text) => show({ type: "text", text }),
          sendMenu: async (_to, text, _button, rows) => show({ type: "menu", text, rows }),
          acknowledge: async () => {},
        },
        assistant: limitedAssistant,
        agents: { notify: async (_customer, text) => show({ type: "alert", text }) },
        store: new MemoryStore(),
        log: sessionLog,
      }),
    };
    return session;
  }

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", deps.proxies);
  app.use((_req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Strict-Transport-Security": "max-age=31536000",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });
  app.use(express.static(deps.publicDir));

  app.get(["/health", "/ready"], (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api", rateLimit({ windowMs: 60_000, limit: MAX_REQUESTS_PER_MINUTE, standardHeaders: true, legacyHeaders: false }));

  app.get("/api/info", async (req, res) => {
    const documents = await deps.documents();
    res.json({
      documents: documents.map(({ name, text }) => ({ name, text })),
      remaining: limits.remaining(req.ip ?? ""),
      sourceUrl: deps.sourceUrl,
    });
  });

  app.post("/api/chat", express.json({ limit: "10kb" }), async (req, res) => {
    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.sendStatus(400);
      return;
    }
    const { session: id, text, choice } = parsed.data;
    const session = openSession(id);
    if (session.current) {
      res.sendStatus(409);
      return;
    }

    const visitor = req.ip ?? "";
    const exchange: Exchange = { visitor, events: [] };
    session.current = exchange;
    try {
      const base = { id: randomUUID(), from: id };
      await session.bot.handle(
        choice !== undefined ? { ...base, kind: "choice", choiceId: choice } : { ...base, kind: "text", text: text! }
      );
    } finally {
      session.current = null;
    }
    const { events, decision, limit } = exchange;
    res.json({ events, decision, limit, remaining: limits.remaining(visitor) });
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (status >= 500) log.error({ err }, "request failed");
    res.sendStatus(status);
  };
  app.use(onError);

  return app;
}
