import { sendList, sendText } from "../services/whatsapp";

type Language = "en" | "rw" | "unknown";

// ── Shared menu rows (bilingual labels) ──────────────────────────────────────
// Used both in the welcome message and after every AI answer
export const MENU_BUTTON_LABEL = "Topics / Ibisangwa";
// WhatsApp list row titles have a strict 24-character limit.
export const MENU_ROWS = [
  {
    id: "FAQ_SERVICES",
    title: "📋 Services / Serivisi",    // 22 chars
    description: "What we offer / Ibikorwa byacu",
  },
  {
    id: "FAQ_PRICING",
    title: "💰 Pricing / Ibiciro",        // 20 chars
    description: "Cost of services / Ibiciro",
  },
  {
    id: "FAQ_LOCATION",
    title: "📍 Location / Aho",           // 17 chars
    description: "Where to find us / Aho tuherereye",
  },
  {
    id: "FAQ_CONTACT",
    title: "📞 Talk to Us / Vugana",      // 22 chars
    description: "Speak with a specialist",
  },
];

// ── FAQ answers — button shortcuts bypass AI for speed ───────────────────────
const answers: Record<string, { en: string; rw: string }> = {
  FAQ_SERVICES: {
    en: "📋 *Our Services*\n\nResponsible Mining Solutions offers:\n• Environmental consulting\n• Mine safety audits\n• Regulatory compliance support\n• Sustainable mining advisory\n\nWe serve clients across Rwanda and East Africa.\n\n_Type a question or choose a topic below._",
    rw: "📋 *Serivisi Zacu*\n\nResponsible Mining Solutions itanga:\n• Inama z'ibidukikije\n• Kwipimisha umutekano mu migodi\n• Gufasha mu kubahiriza amategeko\n• Inama ku bucukuzi burambye\n\nDukorana n'abakiliya mu Rwanda no muri Afurika y'Iburasirazuba.\n\n_Andika ikibazo cyawe cyangwa hitamo insangwa hano._",
  },
  FAQ_PRICING: {
    en: "💰 *Pricing*\n\nOur pricing depends on the scope and type of project. Consultations start from 50,000 RWF.\n\nContact our team for a detailed quote tailored to your needs.\n\n_Type a question or choose a topic below._",
    rw: "💰 *Ibiciro*\n\nIbiciro bitandukana biteganye n'ubunini bw'umushinga. Inama zacu zitangira kuri 50,000 RWF.\n\nTwandikire itsinda ryacu kugira ngo tubone igiciro gikwiye ibyifuzo byawe.\n\n_Andika ikibazo cyawe cyangwa hitamo insangwa hano._",
  },
  FAQ_LOCATION: {
    en: "📍 *Our Location*\n\nOur offices are located in Kigali, Rwanda.\n\nWe serve clients across Rwanda and the East African region. Contact us to arrange a meeting or site visit.\n\n_Type a question or choose a topic below._",
    rw: "📍 *Aho Tuherereye*\n\nIbiro byacu biri i Kigali, Rwanda.\n\nDukorana n'abakiliya mu Rwanda no muri Afurika y'Iburasirazuba yose. Twandikire kugira ngo duhuze inama.\n\n_Andika ikibazo cyawe cyangwa hitamo insangwa hano._",
  },
};

// ── Show the topic menu (after an AI answer, as an "anything else?" prompt) ──
export async function sendMainMenu(
  phone: string,
  language: Language
): Promise<void> {
  const body =
    language === "rw"
      ? "Hari ikindi twakora? 😊\nHitamo insangwa cyangwa andika ikibazo:"
      : "Is there anything else I can help with? 😊\nChoose a topic or type your question:";

  await sendList(phone, body, MENU_BUTTON_LABEL, MENU_ROWS);
}

// ── Handle when a customer taps one of the menu buttons ─────────────────────
export async function handleMenuSelection(
  phone: string,
  language: Language,
  rowId: string,
  freeText: string,
  escalate: (phone: string, name: string, msg: string) => Promise<void>
): Promise<void> {
  // "Talk to Team" always escalates
  if (rowId === "FAQ_CONTACT") {
    await escalate(phone, phone, freeText || "Customer requested to speak with a specialist.");
    return;
  }

  const lang: "en" | "rw" = language === "rw" ? "rw" : "en";
  const answer = answers[rowId]?.[lang];

  if (answer) {
    await sendText(phone, answer);
    await sendMainMenu(phone, lang);
    return;
  }

  // Unknown ID — show menu again
  await sendMainMenu(phone, lang);
}
