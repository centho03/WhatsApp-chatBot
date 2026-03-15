import { IncomingMessage } from "../types";
import { getSession } from "../services/redis";
import { sendText } from "../services/whatsapp";
import { escalateToAgent } from "../services/chatwoot";
import { sendLanguagePrompt, handleLanguageSelection } from "../flows/languageFlow";
import { sendMainMenu, handleMenuSelection } from "../flows/menuFlow";

export async function handleIncomingMessage(msg: IncomingMessage): Promise<void> {
  const phone = msg.from;

  // Extract text and interactive selection from the message
  const freeText = msg.text?.body?.trim() ?? "";
  const buttonId =
    msg.interactive?.button_reply?.id ??
    msg.interactive?.list_reply?.id ??
    "";

  // "menu" keyword resets the user back to the main menu at any time
  if (freeText.toLowerCase() === "menu") {
    const session = await getSession(phone);
    const language = session?.language ?? "en";
    await sendMainMenu(phone, language);
    return;
  }

  const session = await getSession(phone);

  // ── NEW USER ─────────────────────────────────────────────
  if (!session) {
    await sendLanguagePrompt(phone);
    return;
  }

  // ── AWAITING LANGUAGE SELECTION ──────────────────────────
  if (session.state === "AWAITING_LANGUAGE") {
    if (buttonId === "LANG_EN" || buttonId === "LANG_RW") {
      await handleLanguageSelection(phone, buttonId, sendMainMenu);
    } else {
      // They typed something instead of tapping the button — re-prompt
      await sendLanguagePrompt(phone);
    }
    return;
  }

  // ── AWAITING MENU SELECTION ───────────────────────────────
  if (session.state === "AWAITING_MENU") {
    if (buttonId) {
      // They tapped a menu item
      await handleMenuSelection(
        phone,
        session.language,
        buttonId,
        freeText,
        async (p, name, txt) => {
          await escalateToAgent(p, name, txt);
          await sendText(
            p,
            session.language === "rw"
              ? "✅ Umushitsi azakuvugana nawe vuba. Murakoze!"
              : "✅ An agent will be with you shortly. Thank you for your patience!"
          );
        }
      );
    } else if (freeText) {
      // They typed a free-text message — escalate to a human
      await escalateToAgent(phone, phone, freeText);
      await sendText(
        phone,
        session.language === "rw"
          ? "✅ Umushitsi azakuvugana nawe vuba. Murakoze!"
          : "✅ Your message has been received. An agent will be with you shortly!"
      );
    }
    return;
  }

  // ── ALREADY ESCALATED ─────────────────────────────────────
  if (session.state === "ESCALATED") {
    // Agent is handling it — don't interfere, just acknowledge
    await sendText(
      phone,
      session.language === "rw"
        ? "⏳ Umushitsi arahari kandi azakuvugana. Fata akanya gato."
        : "⏳ You're already connected with an agent. They will reply to you shortly."
    );
    return;
  }
}
