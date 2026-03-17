import { GoogleGenerativeAI } from "@google/generative-ai";
import { getFaqs } from "./sheets";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY as string);

export interface AiResult {
  answer: string;
  shouldEscalate: boolean;
  detectedLanguage: "en" | "rw";
}

export async function askAI(
  customerMessage: string,
  sessionLanguage: "en" | "rw" | "unknown"
): Promise<AiResult> {
  const faqs = await getFaqs();
  const model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });

  const faqContext = faqs
    .map(
      (f, i) =>
        `FAQ ${i + 1}:\n` +
        `EN Q: ${f.question_en}\nEN A: ${f.answer_en}\n` +
        `RW Q: ${f.question_rw}\nRW A: ${f.answer_rw}\n` +
        `Keywords: ${f.keywords}`
    )
    .join("\n\n");

  const prompt = `You are a professional customer service assistant for Responsible Mining Solutions, a mining consultancy company based in Rwanda.

LANGUAGE INSTRUCTIONS:
- Detect whether the customer is writing in English or Kinyarwanda
- Always respond in the SAME language the customer used
- If the language is unclear, default to English

FAQ DATABASE:
${faqContext}

CUSTOMER MESSAGE: "${customerMessage}"

INSTRUCTIONS:
1. If the FAQ database contains a relevant answer, respond helpfully and concisely (under 150 words)
2. If the question is not covered in the FAQ — or you are not confident — respond with exactly the single word: ESCALATE
3. Never make up information that is not in the FAQ database
4. Be professional, warm, and friendly
5. On a new line at the very end of your response, add exactly this JSON (no extra text): {"lang":"en"} or {"lang":"rw"}

YOUR RESPONSE:`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text().trim();

  // Extract language detection tag
  let detectedLanguage: "en" | "rw" =
    sessionLanguage === "unknown" ? "en" : sessionLanguage;
  const langMatch = raw.match(/\{"lang":"(en|rw)"\}/);
  if (langMatch) {
    detectedLanguage = langMatch[1] as "en" | "rw";
  }

  // Clean the response — remove the JSON tag
  const cleanAnswer = raw.replace(/\{"lang":"(en|rw)"\}/, "").trim();

  if (
    cleanAnswer.toUpperCase() === "ESCALATE" ||
    cleanAnswer.toUpperCase().startsWith("ESCALATE")
  ) {
    return { answer: "", shouldEscalate: true, detectedLanguage };
  }

  return { answer: cleanAnswer, shouldEscalate: false, detectedLanguage };
}
