import type { Language } from "./types";

// Everything specific to one business lives here and in the knowledge folder.
// Kivu Ridge Advisory is a fictional company used to demonstrate the bot.

type Localized = Record<Language, string>;

export interface MenuItem {
  id: string;
  /** WhatsApp rejects list titles over 24 characters. */
  title: string;
  description: string;
  /** A fixed answer, or null when the item hands over to a person. */
  answer: Localized | null;
}

export const business = {
  name: "Kivu Ridge Advisory",
  description: "a mining consultancy based in Kigali, Rwanda",
  fallbackContact: "hello@kivuridge.example",
  /** Preferred Kinyarwanda for terms the model tends to translate badly. */
  kinyarwandaTerms: { "site visit": "gusura aho mukorera" },
};

export const menu: MenuItem[] = [
  {
    id: "FAQ_SERVICES",
    title: "📋 Services / Serivisi",
    description: "What we offer / Ibikorwa byacu",
    answer: {
      en: "📋 *Our services*\n\n• Environmental consulting\n• Mine safety audits\n• Regulatory compliance support\n• Sustainable mining advisory\n\nWe serve clients across Rwanda and East Africa.",
      rw: "📋 *Serivisi zacu*\n\n• Inama z'ibidukikije\n• Kugenzura umutekano mu birombe\n• Gufasha mu kubahiriza amategeko\n• Inama ku bucukuzi burambye\n\nDukorana n'abakiliya mu Rwanda no muri Afurika y'Iburasirazuba.",
    },
  },
  {
    id: "FAQ_PRICING",
    title: "💰 Pricing / Ibiciro",
    description: "Cost of services / Ibiciro",
    answer: {
      en: "💰 *Pricing*\n\nConsultations start from 50,000 RWF. The final price depends on the scope of your project.\n\nTell me about your project, or choose *Talk to us* for a quote.",
      rw: "💰 *Ibiciro*\n\nInama zacu zitangira kuri 50,000 RWF. Igiciro cya nyuma giterwa n'ingano y'umushinga.\n\nTubwire umushinga wawe, cyangwa uhitemo *Vugana* kugira ngo ubone igiciro.",
    },
  },
  {
    id: "FAQ_LOCATION",
    title: "📍 Location / Aho turi",
    description: "Where to find us / Aho tuherereye",
    answer: {
      en: "📍 *Our location*\n\nOur office is in Kigali, Rwanda. We also visit sites across the country and the region.",
      rw: "📍 *Aho tuherereye*\n\nIbiro byacu biri i Kigali, mu Rwanda. Dushobora no gusura aho mukorera, hirya no hino mu gihugu no mu karere.",
    },
  },
  {
    id: "TALK_TO_US",
    title: "📞 Talk to us / Vugana",
    description: "Speak with a specialist",
    answer: null,
  },
];
