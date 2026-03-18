"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.escalateToAgent = escalateToAgent;
const whatsapp_1 = require("./whatsapp");
// Notify the human agent via WhatsApp that a customer needs help.
// The agent then opens Meta Business Suite (business.facebook.com)
// or the WhatsApp Business App and replies directly to the customer there.
async function escalateToAgent(customerPhone, _customerName, firstMessage) {
    const agentPhone = process.env.AGENT_WHATSAPP_NUMBER;
    await (0, whatsapp_1.sendText)(agentPhone, `🔔 *New customer request*\n\nCustomer: +${customerPhone}\nMessage: "${firstMessage}"\n\nPlease open Meta Business Suite or WhatsApp Business App and reply to them directly.`);
}
