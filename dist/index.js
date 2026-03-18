"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const messageHandler_1 = require("./handlers/messageHandler");
const app = (0, express_1.default)();
app.use(express_1.default.json());
const PORT = process.env.PORT ?? 3000;
// ── GET /webhook — Meta verification handshake ────────────────
// Meta calls this once when you register your webhook URL.
// It sends a challenge token; you echo it back to prove you own the server.
app.get("/webhook", (req, res) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (mode === "subscribe" && token === process.env.WEBHOOK_VERIFY_TOKEN) {
        console.log("✅ Webhook verified by Meta");
        res.status(200).send(challenge);
    }
    else {
        console.warn("❌ Webhook verification failed — token mismatch");
        res.sendStatus(403);
    }
});
// ── POST /webhook — Incoming messages from customers ─────────
app.post("/webhook", async (req, res) => {
    // Always respond 200 immediately — Meta will retry if we don't
    res.sendStatus(200);
    const payload = req.body;
    try {
        const messages = payload.entry?.[0]?.changes?.[0]?.value?.messages;
        if (!messages || messages.length === 0)
            return;
        for (const msg of messages) {
            // Skip non-actionable message types (images, audio, etc. for now)
            if (msg.type !== "text" && msg.type !== "interactive") {
                console.log(`Skipping message type: ${msg.type} from ${msg.from}`);
                continue;
            }
            await (0, messageHandler_1.handleIncomingMessage)(msg);
        }
    }
    catch (err) {
        console.error("Error processing webhook payload:", err?.response?.data ?? err?.message ?? err);
    }
});
// ── Health check ──────────────────────────────────────────────
app.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});
app.listen(PORT, () => {
    console.log(`🚀 WhatsApp Bot server running on port ${PORT}`);
});
