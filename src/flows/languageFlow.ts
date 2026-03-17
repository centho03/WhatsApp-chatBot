import { sendList } from "../services/whatsapp";
import { setSession } from "../services/redis";
import { MENU_ROWS, MENU_BUTTON_LABEL } from "./menuFlow";

// Sends the welcome message + topic menu to a new (or reset) user.
// No language selection step — AI detects the language from the first typed message.
export async function sendWelcome(phone: string): Promise<void> {
  await sendList(
    phone,
    "⛏️ Welcome to Responsible Mining Solutions!\nMurakaza neza muri Responsible Mining Solutions!\n\nHow can we help you today?\nTwabafasha iki uyu munsi?\n\n💬 Type your question, or choose a topic below 👇",
    MENU_BUTTON_LABEL,
    MENU_ROWS
  );

  await setSession(phone, { state: "AWAITING_MENU", language: "unknown" });
}
