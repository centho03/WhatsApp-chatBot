// ─────────────────────────────────────────────────────────────────────────────
// Google Sheets knowledge base service
//
// RIGHT NOW: uses mock FAQ data so the AI works immediately.
// LATER: once the Google Sheet is ready, uncomment the Google Sheets API block
//        below and delete the MOCK_FAQS block. The rest of the code stays identical.
// ─────────────────────────────────────────────────────────────────────────────

export interface FaqRow {
  question_en: string;
  answer_en: string;
  question_rw: string;
  answer_rw: string;
  keywords: string;
}

let cachedFaqs: FaqRow[] | null = null;
let lastFetch = 0;
const CACHE_TTL = 10 * 60 * 1000; // refresh every 10 minutes

// ── MOCK DATA ─────────────────────────────────────────────────────────────────
// Replace this content with your friend's real answers.
// When the Google Sheet is connected, this block gets deleted entirely.
const MOCK_FAQS: FaqRow[] = [
  {
    question_en: "What services do you offer?",
    answer_en:
      "Responsible Mining Solutions offers environmental consulting, mine safety audits, regulatory compliance support, and sustainable mining practice advisory services across Rwanda and East Africa.",
    question_rw: "Mutanga serivisi zihe?",
    answer_rw:
      "Responsible Mining Solutions itanga serivisi zo gusuzuma ibidukikije, kwipimisha umutekano mu migodi, gufasha mu kubahiriza amategeko, no gutanga inama ku bikorwa by'ubucukuzi burambye mu Rwanda no muri Afurika y'Iburasirazuba.",
    keywords: "services, offer, provide, what do you do, serivisi, ibikorwa",
  },
  {
    question_en: "How much do your services cost?",
    answer_en:
      "Our pricing depends on the scope and type of project. Consultations start from 50,000 RWF. Please contact our team for a detailed quote tailored to your needs.",
    question_rw: "Ibiciro by'serivisi zanyu ni bingahe?",
    answer_rw:
      "Ibiciro bitandukana biteganye n'ubunini bw'umushinga. Inama zacu zitangira kuri 50,000 RWF. Twandikire itsinda ryacu kugira ngo tubone igiciro gikwiye ibyifuzo byawe.",
    keywords: "price, cost, how much, pricing, fees, ibiciro, giciro",
  },
  {
    question_en: "Where are you located?",
    answer_en:
      "Our offices are located in Kigali, Rwanda. We serve clients across Rwanda and the broader East African region. Contact us to arrange a meeting or site visit.",
    question_rw: "Muherereye he?",
    answer_rw:
      "Ibiro byacu biri i Kigali, Rwanda. Dukorana n'abakiliya mu Rwanda no muri Afurika y'Iburasirazuba yose. Twandikire kugira ngo duhuze inama cyangwa urugendo.",
    keywords: "location, address, where, office, find, kigali, aho",
  },
  {
    question_en: "How do I contact your team?",
    answer_en:
      "You can reach us through this WhatsApp number. You can also request a callback and one of our specialists will get back to you within 24 hours.",
    question_rw: "Nshobora gute kuvugana n'itsinda ryanyu?",
    answer_rw:
      "Ushobora kugera ku itsinda ryacu ukoresheje numero iyi ya WhatsApp. Usaba guhamagariwa kandi umwe mu inzobere zacu azakuvugana nawe mu masaha 24.",
    keywords: "contact, reach, call, phone, team, talk, email, vugana, itsinda",
  },
  {
    question_en: "Do you work with small scale miners?",
    answer_en:
      "Yes, we work with artisanal and small-scale miners (ASM) as well as large mining companies. We tailor our services to suit the needs and budget of every client.",
    question_rw: "Mukorana n'abacukuzi bato?",
    answer_rw:
      "Yego, dukorana n'abacukuzi bato (ASM) no n'amasosiyeti manini. Dutunganya serivisi zacu kugira ngo zihuze ibyifuzo n'ingengo y'amafaranga y'umukiliya wese.",
    keywords:
      "small scale, artisanal, ASM, small miner, large company, who do you work with, abacukuzi",
  },
];

// ── TODO: GOOGLE SHEETS INTEGRATION ──────────────────────────────────────────
// When your friend's sheet is ready, replace the getFaqs() function body with:
//
// import { google } from "googleapis";
// const auth = new google.auth.GoogleAuth({
//   credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON as string),
//   scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
// });
// const sheets = google.sheets({ version: "v4", auth });
// const res = await sheets.spreadsheets.values.get({
//   spreadsheetId: process.env.GOOGLE_SHEET_ID,
//   range: "Sheet1!A2:E",
// });
// const rows = res.data.values ?? [];
// cachedFaqs = rows.map((r) => ({
//   question_en: r[0] ?? "", answer_en: r[1] ?? "",
//   question_rw: r[2] ?? "", answer_rw: r[3] ?? "",
//   keywords: r[4] ?? "",
// }));
// ─────────────────────────────────────────────────────────────────────────────

export async function getFaqs(): Promise<FaqRow[]> {
  const now = Date.now();
  if (cachedFaqs && now - lastFetch < CACHE_TTL) {
    return cachedFaqs;
  }
  cachedFaqs = MOCK_FAQS;
  lastFetch = now;
  return cachedFaqs;
}
