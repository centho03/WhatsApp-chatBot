"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleIncomingMessage = handleIncomingMessage;
const redis_1 = require("../services/redis");
const whatsapp_1 = require("../services/whatsapp");
const chatwoot_1 = require("../services/chatwoot");
const languageFlow_1 = require("../flows/languageFlow");
const menuFlow_1 = require("../flows/menuFlow");
const ai_1 = require("../services/ai");
async function handleIncomingMessage(msg) {
    const phone = msg.from;
    const freeText = msg.text?.body?.trim() ?? "";
    const buttonId = msg.interactive?.button_reply?.id ??
        msg.interactive?.list_reply?.id ??
        "";
    console.log(`[MSG] from=${phone} text="${freeText}" buttonId="${buttonId}"`);
    // ── NEW USER or "menu" keyword — always show welcome ──────────────────────
    const session = await (0, redis_1.getSession)(phone);
    const isMenuReset = freeText.toLowerCase() === "menu";
    if (!session || isMenuReset) {
        await (0, redis_1.setSession)(phone, { state: "AWAITING_MENU", language: "unknown" });
        await (0, languageFlow_1.sendWelcome)(phone);
        return;
    }
    // ── Customer tapped a menu button ─────────────────────────────────────────
    if (buttonId) {
        await (0, menuFlow_1.handleMenuSelection)(phone, session.language, buttonId, freeText, async (p, name, txt) => {
            // Fire-and-forget agent notification — don't block the customer reply
            (0, chatwoot_1.escalateToAgent)(p, name, txt).catch((err) => console.error("Agent notification failed:", err));
            const lang = session.language === "rw" ? "rw" : "en";
            await (0, whatsapp_1.sendText)(p, lang === "rw"
                ? "✅ Itsinda ryacu rizakuvugana nawe vuba. Murakoze!\n\nUshobora gukomeza kwandika ikibazo cyawe hano."
                : "✅ Our team has been notified and will be in touch shortly.\n\nYou can keep typing your question here anytime.");
        });
        return;
    }
    // ── Customer typed a free-text question — route through AI ────────────────
    if (freeText) {
        try {
            const result = await (0, ai_1.askAI)(freeText, session.language);
            // Update language in session from what AI detected
            await (0, redis_1.setSession)(phone, {
                ...session,
                language: result.detectedLanguage,
            });
            if (result.shouldEscalate) {
                // Notify agent but keep customer in normal mode so they can still chat
                (0, chatwoot_1.escalateToAgent)(phone, phone, freeText).catch((err) => console.error("Agent notification failed:", err));
                await (0, whatsapp_1.sendText)(phone, result.detectedLanguage === "rw"
                    ? "Ntibishoboka ko mba ikibazo cyawe nkijawuye neza. Itsinda ryacu ryamenyeshejwe kandi rizakuvugana nawe vuba. ✅\n\nUshobora gukomeza kwandika ikibazo cyawe!"
                    : "I don't have enough information to answer that perfectly. Our team has been notified and will reply soon. ✅\n\nFeel free to keep asking questions!");
                // Show the menu as a helpful fallback
                await (0, menuFlow_1.sendMainMenu)(phone, result.detectedLanguage === "rw" ? "rw" : "en");
                return;
            }
            // AI answered — send reply then show menu for follow-ups
            await (0, whatsapp_1.sendText)(phone, result.answer);
            await (0, menuFlow_1.sendMainMenu)(phone, result.detectedLanguage === "rw" ? "rw" : "en");
        }
        catch (err) {
            // AI is unavailable (expired key, quota, network) — never leave user with silence
            console.error("AI service error:", err?.message ?? err);
            const lang = session.language === "rw" ? "rw" : "en";
            await (0, whatsapp_1.sendText)(phone, lang === "rw"
                ? "Nshobora gusubiza iki gihe. Hitamo insangwa hano hasi. 👇"
                : "I can't answer that right now. Please choose a topic from the menu below. 👇");
            await (0, menuFlow_1.sendMainMenu)(phone, lang);
        }
    }
}
