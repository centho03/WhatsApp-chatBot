import { IncomingMessage } from "../types";
import { getSession, setSession, updateState } from "../services/redis";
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

  // "menu" keyword resets back to the welcome screen at any time
  if (freeText.toLowerCase() === "menu") {
    await setSession(phone, { state: "AWAITING_MENU", language: "unknown" });
    await sendWelcome(phone);
    return;
  }

  const session = await getSession(phone);

  // ── NEW USER ──────────────────────────────────────────────────────────────
  if (!session) {
    await sendWelcome(phone);
    return;
  }

  // ── ALREADY WITH A HUMAN AGENT ────────────────────────────────────────────
  if (session.state === "ESCALATED") {
    await sendText(
      phone,
      session.language === "rw"
        ? "⏳ Umushitsi arahari kandi azakuvugana nawe vuba. Fata akanya gato.\n\nSubiza *menu* gusubira ku matsinda."
        : "⏳ You're already connected with an agent who will reply shortly.\n\nReply *menu* to go back to the main topics."
    );
    return;
  }

  // ── AWAITING MENU ─────────────────────────────────────────────────────────
  if (session.state === "AWAITING_MENU") {

    // Customer tapped a menu button
    if (buttonId) {
      await handleMenuSelection(
        phone,
        session.language,
        buttonId,
        freeText,
        async (p, name, txt) => {
          await escalateToAgent(p, name, txt);
          await updateState(p, "ESCALATED");
          await sendText(
            p,
            session.language === "rw"
              ? "✅ Itsinda ryacu rizakuvugana nawe vuba. Murakoze!\n\nSubiza *menu* gusubira ku matsinda."
              : "✅ Our team will be in touch shortly. Thank you!\n\nReply *menu* to return to the main topics."
          );
        }
      );
      return;
    }

    // Customer typed a free-text question — route through AI
    if (freeText) {
      try {
        const result = await askAI(freeText, session.language);

        // Update detected language in session for future button taps
        await setSession(phone, {
          ...session,
          language: result.detectedLanguage,
        });

        if (result.shouldEscalate) {
          await escalateToAgent(phone, phone, freeText);
          await updateState(phone, "ESCALATED");
          await sendText(
            phone,
            result.detectedLanguage === "rw"
              ? "Ntibishoboka ko mba ikibazo cyawe nkijawuye neza. Itsinda ryacu rizakuvugana nawe vuba. ✅\n\nSubiza *menu* gusubira ku matsinda."
              : "I don't have enough information to answer that well. Our team will be in touch shortly. ✅\n\nReply *menu* to return to the main topics."
          );
          return;
        }
        // AI answered — send reply
        await sendText(phone, result.answer);
      } catch (err: any) {
        console.error("AI service error:", err?.message ?? err);
        // If AI quota is exhausted or temporarily unavailable, fall back to
        // showing the menu rather than escalating the user to a human agent.
        const isQuotaError =
          err?.status === 429 ||
          err?.message?.includes("429") ||
          err?.message?.includes("quota") ||
          err?.message?.includes("RESOURCE_EXHAUSTED");
        if (isQuotaError) {
          await sendText(
            phone,
            session.language === "rw"
              ? "Hafi y'ikibazo cya tekinike gito. Hitamo insangwa mu menu hasi. 👇"
              : "I'm having a little trouble right now. Please choose a topic from the menu below. 👇"
          );
          await sendMainMenu(phone, session.language === "unknown" ? "en" : session.language);
          return;
        }
        await escalateToAgent(phone, phone, freeText);
        await updateState(phone, "ESCALATED");
        await sendText(
          phone,
          "Our team will be in touch shortly. ✅\n\nReply *menu* to return to the main topics."
        );
        return;
      }
      // Show menu after AI answer — outside try/catch so a sendList failure
      // doesn't trigger a false escalation to the human agent
      await sendMainMenu(phone, session.language === "unknown" ? "en" : session.language);
    }
  }
}
