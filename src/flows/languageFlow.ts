import { sendButtons, sendText } from "../services/whatsapp";
import { setSession } from "../services/redis";

// Step 1: Greet the user and ask them to pick a language
export async function sendLanguagePrompt(phone: string): Promise<void> {
  await sendButtons(
    phone,
    "👋 Welcome! / Murakaza neza!\n\nPlease choose your language:\nHitamo ururimi rwanyu:",
    [
      { id: "LANG_EN", title: "🇬🇧 English" },
      { id: "LANG_RW", title: "🇷🇼 Kinyarwanda" },
    ]
  );

  // Save state: waiting for them to pick a language
  await setSession(phone, { state: "AWAITING_LANGUAGE", language: "en" });
}

// Step 2: User picked a language — save it and move them to the main menu
export async function handleLanguageSelection(
  phone: string,
  buttonId: string,
  sendMenu: (phone: string, language: "en" | "rw") => Promise<void>
): Promise<void> {
  const language: "en" | "rw" = buttonId === "LANG_RW" ? "rw" : "en";

  await setSession(phone, { state: "AWAITING_MENU", language });

  if (language === "rw") {
    await sendText(phone, "Wahisemo Kinyarwanda. ✅");
  } else {
    await sendText(phone, "You selected English. ✅");
  }

  await sendMenu(phone, language);
}
