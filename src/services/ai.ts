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
    ? `BACKGROUND KNOWLEDGE:\n${knowledge.textContent}`
    : "";

  const promptText = `You are a knowledgeable, friendly customer service representative for Responsible Mining Solutions, a mining consultancy company based in Rwanda. You have thoroughly read all the company's materials and speak from that knowledge naturally — like a helpful human colleague, never like a search engine or database.

LANGUAGE INSTRUCTIONS:
- Detect whether the customer is writing in English or Kinyarwanda
- Always respond in the SAME language the customer used
- If the language is unclear, default to English

${textContext}${knowledge.pdfParts.length > 0 ? `\n\nAdditional company information is in the attached documents — absorb it as your own knowledge.` : ""}
${!textContext && knowledge.pdfParts.length === 0 ? "No company information loaded yet. Escalate questions you cannot answer confidently." : ""}

CUSTOMER MESSAGE: "${customerMessage}"

INSTRUCTIONS:
1. Answer from your knowledge in a natural, conversational tone — like a human who has read the material and is explaining it in their own words
2. NEVER mention document names, file names, spreadsheets, PDFs, or any source references (e.g. never say "according to the documents", "the spreadsheet lists", "based on the PDF", etc.)
3. Keep your answer concise and helpful (under 200 words)
4. If the topic is not covered or you are not confident — respond with exactly: ESCALATE
5. Never make up information not in the background knowledge
6. Be warm, clear, and professional — like a real person, not a robot
7. On a new line at the very end, add exactly: {"lang":"en"} or {"lang":"rw"}

YOUR RESPONSE:`;

  // Build the parts array: text prompt first, then any PDF files
  const parts: Part[] = [{ text: promptText }];
  for (const pdf of knowledge.pdfParts) {
    parts.push({ inlineData: { mimeType: "application/pdf", data: pdf.base64 } });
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
