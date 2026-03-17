import { IncomingMessage } from "../types";
import { getSession, setSession } from "../services/redis";
import { sendText } from "../services/whatsapp";
import { escalateToAgent } from "../services/chatwoot";
import { sendWelcome } from "../flows/languageFlow";
import { sendMainMenu, handleMenuSelection } from "../flows/menuFlow";
import { askAI } from "../services/ai";

export async function handleIncomingMessage(msg: IncomingMessage): Promise<void> {
  const phone = msg.from;
  const freeText = msg.text?.body?.trim() ?? "";
  const buttonId =
    msg.interactive?.button_reply?.id ??
    msg.interactive?.list_reply?.id ??
    "";

  console.log(`[MSG] from=${phone} text="${freeText}" buttonId="${buttonId}"`);

  // ── NEW USER or "menu" keyword — always show welcome ──────────────────────
  const session = await getSession(phone);
  const isMenuReset = freeText.toLowerCase() === "menu";

  if (!session || isMenuReset) {
    await setSession(phone, { state: "AWAITING_MENU", language: "unknown" });
    await sendWelcome(phone);
    return;
  }

  // ── Customer tapped a menu button ─────────────────────────────────────────
  if (buttonId) {
    await handleMenuSelection(
      phone,
      session.language,
      buttonId,
      freeText,
      async (p, name, txt) => {
        // Fire-and-forget agent notification — don't block the customer reply
        escalateToAgent(p, name, txt).catch((err) =>
          console.error("Agent notification failed:", err)
        );
        const lang = session.language === "rw" ? "rw" : "en";
        await sendText(
          p,
          lang === "rw"
            ? "✅ Itsinda ryacu rizakuvugana nawe vuba. Murakoze!\n\nUshobora gukomeza kwandika ikibazo cyawe hano."
            : "✅ Our team has been notified and will be in touch shortly.\n\nYou can keep typing your question here anytime."
        );
      }
    );
    return;
  }

  // ── Customer typed a free-text question — route through AI ────────────────
  if (freeText) {
    try {
      const result = await askAI(freeText, session.language);

      // Update language in session from what AI detected
      await setSession(phone, {
        ...session,
        language: result.detectedLanguage,
      });

      if (result.shouldEscalate) {
        // Notify agent but keep customer in normal mode so they can still chat
        escalateToAgent(phone, phone, freeText).catch((err) =>
          console.error("Agent notification failed:", err)
        );
        await sendText(
          phone,
          result.detectedLanguage === "rw"
            ? "Ntibishoboka ko mba ikibazo cyawe nkijawuye neza. Itsinda ryacu ryamenyeshejwe kandi rizakuvugana nawe vuba. ✅\n\nUshobora gukomeza kwandika ikibazo cyawe!"
            : "I don't have enough information to answer that perfectly. Our team has been notified and will reply soon. ✅\n\nFeel free to keep asking questions!"
        );
        // Show the menu as a helpful fallback
        await sendMainMenu(
          phone,
          result.detectedLanguage === "rw" ? "rw" : "en"
        );
        return;
      }

      // AI answered — send reply then show menu for follow-ups
      await sendText(phone, result.answer);
      await sendMainMenu(
        phone,
        result.detectedLanguage === "rw" ? "rw" : "en"
      );
    } catch (err: any) {
      // AI is unavailable (expired key, quota, network) — never leave user with silence
      console.error("AI service error:", err?.message ?? err);
      const lang = session.language === "rw" ? "rw" : "en";
      await sendText(
        phone,
        lang === "rw"
          ? "Nshobora gusubiza iki gihe. Hitamo insangwa hano hasi. 👇"
          : "I can't answer that right now. Please choose a topic from the menu below. 👇"
      );
      await sendMainMenu(phone, lang);
    }
  }
}
