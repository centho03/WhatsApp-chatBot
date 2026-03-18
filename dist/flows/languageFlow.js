"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWelcome = sendWelcome;
const whatsapp_1 = require("../services/whatsapp");
const redis_1 = require("../services/redis");
const menuFlow_1 = require("./menuFlow");
// Sends the welcome message + topic menu to a new (or reset) user.
// No language selection step — AI detects the language from the first typed message.
async function sendWelcome(phone) {
    await (0, whatsapp_1.sendList)(phone, "⛏️ Welcome to Responsible Mining Solutions!\nMurakaza neza muri Responsible Mining Solutions!\n\nHow can we help you today?\nTwabafasha iki uyu munsi?\n\n💬 Type your question, or choose a topic below 👇", menuFlow_1.MENU_BUTTON_LABEL, menuFlow_1.MENU_ROWS);
    await (0, redis_1.setSession)(phone, { state: "AWAITING_MENU", language: "unknown" });
}
