"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendText = sendText;
exports.sendButtons = sendButtons;
exports.sendList = sendList;
const axios_1 = __importDefault(require("axios"));
const BASE_URL = `https://graph.facebook.com/v19.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
const headers = () => ({
    Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
    "Content-Type": "application/json",
});
async function post(payload) {
    try {
        await axios_1.default.post(BASE_URL, payload, { headers: headers() });
    }
    catch (err) {
        const detail = err?.response?.data ?? err?.message;
        console.error("WhatsApp API error:", JSON.stringify(detail));
        throw err;
    }
}
// Send a plain text message
async function sendText(to, text) {
    await post({ messaging_product: "whatsapp", to, type: "text", text: { body: text } });
}
// Send up to 3 quick-reply buttons
async function sendButtons(to, bodyText, buttons) {
    await post({
        messaging_product: "whatsapp",
        to,
        type: "interactive",
        interactive: {
            type: "button",
            body: { text: bodyText },
            action: {
                buttons: buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })),
            },
        },
    });
}
// Send a list menu (up to 10 rows)
async function sendList(to, bodyText, buttonLabel, rows) {
    await post({
        messaging_product: "whatsapp",
        to,
        type: "interactive",
        interactive: {
            type: "list",
            body: { text: bodyText },
            action: {
                button: buttonLabel,
                sections: [{ title: "Options", rows }],
            },
        },
    });
}
