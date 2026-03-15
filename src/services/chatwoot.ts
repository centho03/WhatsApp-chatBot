import axios from "axios";

const apiUrl = () => process.env.CHATWOOT_API_URL as string;
const token = () => process.env.CHATWOOT_API_TOKEN as string;
const inboxId = () => Number(process.env.CHATWOOT_INBOX_ID);
const accountId = () => process.env.CHATWOOT_ACCOUNT_ID as string;

const headers = () => ({
  api_access_token: token(),
  "Content-Type": "application/json",
});

// Creates a new Chatwoot contact (or finds existing) and opens a conversation
export async function escalateToAgent(
  phone: string,
  customerName: string,
  firstMessage: string
): Promise<void> {
  // 1. Find or create a contact in Chatwoot by phone number
  // Search for existing contact
  const searchRes = await axios.get(
    `${apiUrl()}/api/v1/accounts/${accountId()}/contacts/search`,
    {
      params: { q: phone, include_contacts: true },
      headers: headers(),
    }
  );

  let contactId: number;

  if (searchRes.data.payload.length > 0) {
    contactId = searchRes.data.payload[0].id;
  } else {
    // Create new contact
    const newContact = await axios.post(
      `${apiUrl()}/api/v1/accounts/${accountId()}/contacts`,
      {
        name: customerName || phone,
        phone_number: `+${phone}`,
      },
      { headers: headers() }
    );
    contactId = newContact.data.id;
  }

  // 2. Create a new conversation assigned to the WhatsApp inbox
  const convoRes = await axios.post(
    `${apiUrl()}/api/v1/accounts/${accountId()}/conversations`,
    {
      contact_id: contactId,
      inbox_id: inboxId(),
      additional_attributes: { mail_subject: "WhatsApp Inquiry" },
    },
    { headers: headers() }
  );

  const conversationId: number = convoRes.data.id;

  // 3. Post the customer's first message into the conversation
  await axios.post(
    `${apiUrl()}/api/v1/accounts/${accountId()}/conversations/${conversationId}/messages`,
    {
      content: firstMessage,
      message_type: "incoming",
      private: false,
    },
    { headers: headers() }
  );
}
