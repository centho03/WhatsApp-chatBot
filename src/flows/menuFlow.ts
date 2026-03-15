import { sendList, sendText } from "../services/whatsapp";

// ─────────────────────────────────────────────
// FAQ content — edit these to match your business
// ─────────────────────────────────────────────
const faqs = {
  en: {
    menu: {
      body: "How can we help you today? 😊\nPlease choose an option below:",
      buttonLabel: "View Options",
      rows: [
        { id: "FAQ_HOURS",    title: "🕐 Opening Hours",       description: "When are you open?" },
        { id: "FAQ_PRICING",  title: "💰 Pricing & Services",  description: "What do you offer and at what cost?" },
        { id: "FAQ_LOCATION", title: "📍 Location",            description: "Where are you located?" },
        { id: "FAQ_ORDER",    title: "📦 Order Status",        description: "Check on an existing order" },
        { id: "FAQ_OTHER",    title: "💬 Talk to a Person",    description: "Speak with a human agent" },
      ],
    },
    answers: {
      FAQ_HOURS:
        "🕐 *Opening Hours*\n\nMonday – Friday: 8:00 AM – 6:00 PM\nSaturday: 9:00 AM – 4:00 PM\nSunday: Closed\n\nReply with *menu* to go back.",
      FAQ_PRICING:
        "💰 *Pricing & Services*\n\nWe offer a range of services starting from 5,000 RWF. For a full quote tailored to your needs, please speak with one of our agents.\n\nReply with *menu* to go back.",
      FAQ_LOCATION:
        "📍 *Our Location*\n\nWe are located in Kigali, Rwanda.\n📌 KG 123 St, Kimihurura\n\nGoogle Maps: https://maps.google.com\n\nReply with *menu* to go back.",
      FAQ_ORDER:
        "📦 *Order Status*\n\nTo check your order status, please share your order number and an agent will assist you shortly.",
    },
  },
  rw: {
    menu: {
      body: "Twakufasha iki uyu munsi? 😊\nHitamo inzira hano:",
      buttonLabel: "Reba Amahitamo",
      rows: [
        { id: "FAQ_HOURS",    title: "🕐 Amasaha y'Akazi",     description: "Murufungurwa ryari?" },
        { id: "FAQ_PRICING",  title: "💰 Ibiciro & Serivisi",  description: "Muraguza iki kandi ku gaciro kingahe?" },
        { id: "FAQ_LOCATION", title: "📍 Aho Duherereye",      description: "Muherereye he?" },
        { id: "FAQ_ORDER",    title: "📦 Iriheruka ry'Itumba", description: "Genzura itumba ryawe" },
        { id: "FAQ_OTHER",    title: "💬 Vugana n'Umuntu",     description: "Vugana n'umushitsi wacu" },
      ],
    },
    answers: {
      FAQ_HOURS:
        "🕐 *Amasaha y'Akazi*\n\nKuwa Mbere – Gatanu: 8:00 – 18:00\nKuwa Gatandatu: 9:00 – 16:00\nKuwa Cyumweru: Tutufunguye\n\nSubiza *menu* gusubira inyuma.",
      FAQ_PRICING:
        "💰 *Ibiciro & Serivisi*\n\nTutanga serivisi zitangira kuri 5,000 RWF. Kugira ngo ubone igiciro gikwiye ibyifuzo byawe, ngombwa uvugane n'umushitsi wacu.\n\nSubiza *menu* gusubira inyuma.",
      FAQ_LOCATION:
        "📍 *Aho Duherereye*\n\nTuherereye i Kigali, Rwanda.\n📌 KG 123 St, Kimihurura\n\nGoogle Maps: https://maps.google.com\n\nSubiza *menu* gusubira inyuma.",
      FAQ_ORDER:
        "📦 *Iriheruka ry'Itumba*\n\nKugira ngo ubone amakuru y'itumba ryawe, twohereza numero y'itumba kandi umushitsi azakureba vuba.",
    },
  },
};

type Language = "en" | "rw";
type FaqId = keyof typeof faqs.en.answers;

export async function sendMainMenu(
  phone: string,
  language: Language
): Promise<void> {
  const { body, buttonLabel, rows } = faqs[language].menu;
  await sendList(phone, body, buttonLabel, rows);
}

export async function handleMenuSelection(
  phone: string,
  language: Language,
  rowId: string,
  freeText: string,
  escalate: (phone: string, name: string, msg: string) => Promise<void>
): Promise<void> {
  // User wants a human agent
  if (rowId === "FAQ_OTHER" || rowId === "ESCALATE") {
    await escalate(phone, phone, freeText || "User requested a human agent.");
    return;
  }

  // User wants a FAQ answer
  const answer = faqs[language].answers[rowId as FaqId];
  if (answer) {
    await sendText(phone, answer);
    return;
  }

  // Unknown selection — show the menu again
  await sendMainMenu(phone, language);
}
