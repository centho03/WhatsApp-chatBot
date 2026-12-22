import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import type { AgentNotifier, Channel, MenuRow, Store } from "../types";

const MAX_TEXT_LENGTH = 4_096;
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 10_000;

const sentSchema = z.object({ messages: z.array(z.object({ id: z.string() })).min(1) });

export interface WhatsAppOptions {
  token: string;
  phoneNumberId: string;
  apiVersion: string;
  fetch?: typeof fetch;
  retryDelayMs?: number;
}

export class WhatsAppClient implements Channel {
  private readonly url: string;

  constructor(private readonly options: WhatsAppOptions) {
    this.url = `https://graph.facebook.com/${options.apiVersion}/${options.phoneNumberId}/messages`;
  }

  async sendText(to: string, text: string): Promise<void> {
    await this.send({ to, type: "text", text: { body: text.slice(0, MAX_TEXT_LENGTH) } });
  }

  async sendMenu(to: string, body: string, button: string, rows: MenuRow[]): Promise<void> {
    await this.send({
      to,
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: body },
        action: { button, sections: [{ title: "Topics", rows }] },
      },
    });
  }

  async acknowledge(messageId: string): Promise<void> {
    await this.post({ status: "read", message_id: messageId, typing_indicator: { type: "text" } });
  }

  /** Sends a message and returns its id, which later status updates refer to. */
  async send(message: object): Promise<string> {
    const parsed = sentSchema.parse(await this.post({ recipient_type: "individual", ...message }));
    return parsed.messages[0]!.id;
  }

  private async post(payload: object): Promise<unknown> {
    const { token, fetch: doFetch = fetch, retryDelayMs = 500 } = this.options;
    for (let attempt = 1; ; attempt++) {
      const res = await doFetch(this.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return res.json();

      const detail = (await res.text()).slice(0, 500);
      // Timeouts are not retried: the message may have been sent already.
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === MAX_ATTEMPTS) {
        throw new Error(`WhatsApp API responded ${res.status}: ${detail}`);
      }
      await sleep(retryDelayMs * 2 ** (attempt - 1));
    }
  }
}

export interface AgentOptions {
  phone: string;
  /** Approved template with two body variables: customer link and message. */
  template?: { name: string; language: string };
}

/**
 * Alerts the human agent on WhatsApp.
 *
 * WhatsApp only delivers free-form text to people who messaged the business in
 * the last 24 hours. An approved template has no such limit, so production
 * should configure one. Either way the alert id is stored, so a delivery
 * failure reported later can be passed on to the customer.
 */
export class WhatsAppAgentNotifier implements AgentNotifier {
  constructor(
    private readonly client: Pick<WhatsAppClient, "send">,
    private readonly store: Pick<Store, "saveAlert">,
    private readonly options: AgentOptions
  ) {}

  async notify(customer: string, message: string): Promise<void> {
    const { phone, template } = this.options;
    const link = `https://wa.me/${customer}`;
    const summary = message.replace(/\s+/g, " ").slice(0, 500);

    const id = await this.client.send(
      template
        ? {
            to: phone,
            type: "template",
            template: {
              name: template.name,
              language: { code: template.language },
              components: [
                {
                  type: "body",
                  parameters: [
                    { type: "text", text: link },
                    { type: "text", text: summary },
                  ],
                },
              ],
            },
          }
        : {
            to: phone,
            type: "text",
            text: { body: `🔔 *New customer request*\n\n${summary}\n\nReply to them here: ${link}` },
          }
    );
    await this.store.saveAlert(id, customer);
  }
}
