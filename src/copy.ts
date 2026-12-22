import { business } from "./business";
import type { Language } from "./types";

export const MENU_BUTTON = "Topics / Ingingo";

export const welcome =
  `⛏️ Welcome to ${business.name}!\nMurakaza neza kuri ${business.name}!\n\n` +
  "I'm the virtual assistant. Type your question, or choose a topic below 👇\n" +
  "Ndi umufasha koranabuhanga. Andika ikibazo cyawe, cyangwa uhitemo ingingo hano hasi 👇";

export const unsupportedMedia =
  "I can only read text messages for now. Please type your question 🙏\n\n" +
  "Ubu nshobora gusoma ubutumwa bwanditse gusa. Andika ikibazo cyawe 🙏";

const copy = {
  handoff: {
    en: "✅ I've passed this to our team and someone will contact you here on WhatsApp. You can keep asking me questions in the meantime.",
    rw: "✅ Ubutumwa bwawe nabugejeje ku itsinda ryacu, umwe muri bo arakuvugisha kuri WhatsApp. Hagati aho ushobora gukomeza kumbaza ibibazo.",
  },
  handoffUnknown: {
    en: "I don't have a reliable answer to that, so I've passed your question to our team. Someone will contact you here on WhatsApp ✅",
    rw: "Nta gisubizo cyizewe mfite kuri icyo kibazo, nakigejeje ku itsinda ryacu. Umwe muri bo arakuvugisha kuri WhatsApp ✅",
  },
  handoffFailed: {
    en: `Sorry, I couldn't reach our team just now. Please write to us at ${business.fallbackContact} and we'll get back to you.`,
    rw: `Mutwihanganire, sinabashije kugera ku itsinda ryacu. Mwatwandikira kuri ${business.fallbackContact} tukabasubiza.`,
  },
  assistantDown: {
    en: "Sorry, I can't answer typed questions right now. You can still choose a topic below 👇",
    rw: "Mutwihanganire, sinshobora gusubiza ibibazo byanditse muri aka kanya. Mushobora guhitamo ingingo hano hasi 👇",
  },
  slowDown: {
    en: "You're sending messages faster than I can answer. Please wait a minute and try again 🙏",
    rw: "Murimo kohereza ubutumwa bwinshi icyarimwe. Mutegereze umunota mwongere mugerageze 🙏",
  },
} satisfies Record<string, Record<Language, string>>;

export const say = (key: keyof typeof copy, language: Language): string => copy[key][language];
