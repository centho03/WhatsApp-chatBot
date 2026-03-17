import "dotenv/config";
import express, { Request, Response } from "express";
import { WhatsAppWebhookPayload } from "./types";
import { handleIncomingMessage } from "./handlers/messageHandler";

const app = express();
app.use(express.json());

const PORT = process.env.PORT ?? 3000;

// ── GET /webhook — Meta verification handshake ────────────────
// Meta calls this once when you register your webhook URL.
// It sends a challenge token; you echo it back to prove you own the server.
app.get("/webhook", (req: Request, res: Response) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.WEBHOOK_VERIFY_TOKEN) {
    console.log("✅ Webhook verified by Meta");
    res.status(200).send(challenge);
  } else {
    console.warn("❌ Webhook verification failed — token mismatch");
    res.sendStatus(403);
  }
});

// ── POST /webhook — Incoming messages from customers ─────────
app.post("/webhook", async (req: Request, res: Response) => {
  // Always respond 200 immediately — Meta will retry if we don't
  res.sendStatus(200);

  const payload = req.body as WhatsAppWebhookPayload;

  try {
    const messages = payload.entry?.[0]?.changes?.[0]?.value?.messages;
    if (!messages || messages.length === 0) return;

    for (const msg of messages) {
      // Skip non-actionable message types (images, audio, etc. for now)
      if (msg.type !== "text" && msg.type !== "interactive") {
        console.log(`Skipping message type: ${msg.type} from ${msg.from}`);
        continue;
      }
      await handleIncomingMessage(msg);
    }
  } catch (err: any) {
    console.error("Error processing webhook payload:", err?.response?.data ?? err?.message ?? err);
  }
});

// ── Health check ──────────────────────────────────────────────
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`🚀 WhatsApp Bot server running on port ${PORT}`);
});
