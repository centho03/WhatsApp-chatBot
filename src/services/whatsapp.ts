import axios from "axios";

const BASE_URL = `https://graph.facebook.com/v19.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

const headers = () => ({
  Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
  "Content-Type": "application/json",
});

async function post(payload: object): Promise<void> {
  try {
    await axios.post(BASE_URL, payload, { headers: headers() });
  } catch (err: any) {
    const detail = err?.response?.data ?? err?.message;
    console.error("WhatsApp API error:", JSON.stringify(detail));
    throw err;
  }
}

// Send a plain text message
export async function sendText(to: string, text: string): Promise<void> {
  await post({ messaging_product: "whatsapp", to, type: "text", text: { body: text } });
}

// Send up to 3 quick-reply buttons
export async function sendButtons(
  to: string,
  bodyText: string,
  buttons: { id: string; title: string }[]
): Promise<void> {
  await post({
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: bodyText },
      action: {
        buttons: buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })),
      },
    },
  });
}

// Send a list menu (up to 10 rows)
export async function sendList(
  to: string,
  bodyText: string,
  buttonLabel: string,
  rows: { id: string; title: string; description?: string }[]
): Promise<void> {
  await post({
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: bodyText },
      action: {
        button: buttonLabel,
        sections: [{ title: "Options", rows }],
      },
    },
  });
}
