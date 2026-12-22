import { menu } from "./business";
import { MENU_BUTTON, say, unsupportedMedia, welcome } from "./copy";
import { maskPhone, type Logger } from "./logger";
import type { AgentNotifier, Assistant, Channel, Incoming, Session, Store } from "./types";

const MAX_MESSAGES_PER_MINUTE = 10;
const MAX_QUESTION_LENGTH = 1_000;
const MAX_HISTORY_TURNS = 10;

const GREETING = /^(hi|hello|hey|good (morning|afternoon|evening)|muraho|mwaramutse|mwiriwe|bite|menu|start)[\s!.,?👋]*$/iu;

export interface BotDeps {
  channel: Channel;
  assistant: Assistant;
  agents: AgentNotifier;
  store: Store;
  log: Logger;
}

/** The conversation itself. Knows nothing about HTTP, WhatsApp or Gemini. */
export class Bot {
  constructor(private readonly deps: BotDeps) {}

  async handle(message: Incoming): Promise<void> {
    const { channel, store, log } = this.deps;
    const user = message.from;

    // Meta redelivers webhooks, so the same message can arrive more than once.
    if (!(await store.claimMessage(message.id))) return;

    const existing = await store.getSession(user);
    const session: Session = existing ?? { language: "en", history: [] };

    const count = await store.countMessage(user);
    if (count > MAX_MESSAGES_PER_MINUTE) {
      // Say so once, then stay quiet until the minute is over.
      if (count === MAX_MESSAGES_PER_MINUTE + 1) {
        await channel.sendText(user, say("slowDown", session.language));
      }
      return;
    }

    log.info({ user: maskPhone(user), kind: message.kind }, "message received");
    channel.acknowledge(message.id).catch((err) => log.debug({ err }, "acknowledge failed"));

    if (message.kind === "unsupported") {
      await channel.sendText(user, unsupportedMedia);
      return;
    }

    if (message.kind === "choice") {
      await this.handleChoice(user, session, message.choiceId);
      return;
    }

    const text = message.text.trim().slice(0, MAX_QUESTION_LENGTH);
    if (!text || GREETING.test(text)) {
      await store.saveSession(user, { language: session.language, history: [] });
      await this.sendMenu(user, welcome);
      return;
    }

    // Someone who opens with a question gets the welcome *and* an answer.
    if (!existing) await this.sendMenu(user, welcome);
    await this.answer(user, session, text);
  }

  /** WhatsApp reported, after the fact, that an agent alert never arrived. */
  async handleFailedDelivery(alertId: string): Promise<void> {
    const { channel, store, log } = this.deps;
    const customer = await store.takeAlert(alertId);
    if (!customer) return;
    log.error({ user: maskPhone(customer) }, "agent alert was not delivered");
    const session = await store.getSession(customer);
    await channel.sendText(customer, say("handoffFailed", session?.language ?? "en"));
  }

  private async handleChoice(user: string, session: Session, choiceId: string): Promise<void> {
    const item = menu.find((m) => m.id === choiceId);
    if (!item) {
      await this.sendMenu(user, welcome);
      return;
    }
    if (item.answer) {
      const answer = item.answer[session.language];
      await this.deps.channel.sendText(user, answer);
      await this.remember(user, session, item.title, answer);
      return;
    }
    const lastQuestion = session.history.findLast((t) => t.role === "user")?.text;
    const reply = await this.handOff(
      user,
      session,
      lastQuestion ? `Asked to talk to someone. Last question: ${lastQuestion}` : "Asked to talk to someone.",
      "handoff"
    );
    await this.remember(user, session, item.title, reply);
  }

  private async answer(user: string, session: Session, question: string): Promise<void> {
    const { assistant, channel, log } = this.deps;

    let result;
    try {
      result = await assistant.reply(question, session.history);
    } catch (err) {
      log.error({ err }, "assistant failed");
      await this.deps.store.saveSession(user, session);
      await this.sendMenu(user, say("assistantDown", session.language));
      return;
    }

    session.language = result.language;
    let reply = result.text;
    if (result.action !== "answer") {
      const confirmation = result.action === "person" ? "handoff" : "handoffUnknown";
      reply = await this.handOff(user, session, question, confirmation);
    } else {
      await channel.sendText(user, reply);
    }
    await this.remember(user, session, question, reply);
  }

  /** Only tells the customer the team was notified once the alert was accepted. */
  private async handOff(
    user: string,
    session: Session,
    message: string,
    confirmation: "handoff" | "handoffUnknown"
  ): Promise<string> {
    let reply = say(confirmation, session.language);
    try {
      await this.deps.agents.notify(user, message);
    } catch (err) {
      this.deps.log.error({ err }, "could not alert agent");
      reply = say("handoffFailed", session.language);
    }
    await this.deps.channel.sendText(user, reply);
    return reply;
  }

  private async remember(user: string, session: Session, asked: string, replied: string): Promise<void> {
    const history = [
      ...session.history,
      { role: "user" as const, text: asked },
      { role: "model" as const, text: replied },
    ].slice(-MAX_HISTORY_TURNS);
    await this.deps.store.saveSession(user, { language: session.language, history });
  }

  private sendMenu(user: string, body: string): Promise<void> {
    const rows = menu.map(({ id, title, description }) => ({ id, title, description }));
    return this.deps.channel.sendMenu(user, body, MENU_BUTTON, rows);
  }
}
