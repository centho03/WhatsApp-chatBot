import { GoogleGenerativeAI, Part } from "@google/generative-ai";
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
  const knowledge = await getKnowledgeBase();
  const model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });

  const textContext = knowledge.textContent
    ? `COMPANY DOCUMENTS (text):\n${knowledge.textContent}`
    : "";

  const promptText = `You are a professional customer service assistant for Responsible Mining Solutions, a mining consultancy company based in Rwanda.

LANGUAGE INSTRUCTIONS:
- Detect whether the customer is writing in English or Kinyarwanda
- Always respond in the SAME language the customer used
- If the language is unclear, default to English

${textContext}${knowledge.pdfParts.length > 0 ? `\n\nThe PDF documents attached above also contain company information — use them to answer questions.` : ""}
${!textContext && knowledge.pdfParts.length === 0 ? "No company documents loaded yet. Escalate questions you cannot answer confidently." : ""}

CUSTOMER MESSAGE: "${customerMessage}"

INSTRUCTIONS:
1. Search the documents for a relevant answer
2. If found, respond helpfully and concisely (under 200 words)
3. If not covered or you are not confident — respond with exactly: ESCALATE
4. Never make up information not in the documents
5. Be professional, warm, and friendly
6. On a new line at the very end, add exactly: {"lang":"en"} or {"lang":"rw"}

YOUR RESPONSE:`;

  // Build the parts array: text prompt first, then any PDF files
  const parts: Part[] = [{ text: promptText }];
  for (const pdf of knowledge.pdfParts) {
    parts.push({ inlineData: { mimeType: "application/pdf", data: pdf.base64 } });
    parts.push({ text: `[End of PDF: ${pdf.name}]` });
  }

  const result = await model.generateContent(parts);
  const raw = result.response.text().trim();

  // Extract language tag
  let detectedLanguage: "en" | "rw" =
    sessionLanguage === "unknown" ? "en" : sessionLanguage;
  const langMatch = raw.match(/\{"lang":"(en|rw)"\}/);
  if (langMatch) detectedLanguage = langMatch[1] as "en" | "rw";

  const cleanAnswer = raw.replace(/\{"lang":"(en|rw)"\}/, "").trim();

  if (
    cleanAnswer.toUpperCase() === "ESCALATE" ||
    cleanAnswer.toUpperCase().startsWith("ESCALATE")
  ) {
    return { answer: "", shouldEscalate: true, detectedLanguage };
  }

  return { answer: cleanAnswer, shouldEscalate: false, detectedLanguage };
}
