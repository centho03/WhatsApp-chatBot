import { sendText } from "./whatsapp";

// Notify the human agent via WhatsApp that a customer needs help.
// The agent then opens Meta Business Suite (business.facebook.com)
// or the WhatsApp Business App and replies directly to the customer there.
export async function escalateToAgent(
  customerPhone: string,
  _customerName: string,
  firstMessage: string
): Promise<void> {
  const agentPhone = process.env.AGENT_WHATSAPP_NUMBER as string;

  await sendText(
    agentPhone,
    `🔔 *New customer request*\n\nCustomer: +${customerPhone}\nMessage: "${firstMessage}"\n\nPlease open Meta Business Suite or WhatsApp Business App and reply to them directly.`
  );
}
