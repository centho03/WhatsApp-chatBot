import { GoogleGenerativeAI } from "@google/generative-ai";
import { getKnowledgeBase } from "./drive";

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
  const knowledgeBase = await getKnowledgeBase();
  const model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });

  const contextSection = knowledgeBase
    ? `COMPANY DOCUMENTS (use these to answer questions):
${knowledgeBase}`
    : `No company documents are loaded yet. Answer based on general knowledge about mining consultancy, or escalate if unsure.`;

  const prompt = `You are a professional customer service assistant for Responsible Mining Solutions, a mining consultancy company based in Rwanda.

LANGUAGE INSTRUCTIONS:
- Detect whether the customer is writing in English or Kinyarwanda
- Always respond in the SAME language the customer used
- If the language is unclear, default to English

${contextSection}

CUSTOMER MESSAGE: "${customerMessage}"

INSTRUCTIONS:
1. Search through the company documents above to find a relevant answer
2. If you find relevant information, respond helpfully and concisely (under 200 words)
3. If the question is not covered in the documents — or you are not confident — respond with exactly the single word: ESCALATE
4. Never make up information that is not in the documents
5. Be professional, warm, and friendly
6. On a new line at the very end of your response, add exactly this JSON (no extra text): {"lang":"en"} or {"lang":"rw"}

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
