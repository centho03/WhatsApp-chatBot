export type Language = "en" | "rw";

export interface Turn {
  role: "user" | "model";
  text: string;
}

export interface Session {
  language: Language;
  history: Turn[];
}

/** What the bot understands, independent of how WhatsApp encodes it. */
export type Incoming = { id: string; from: string } & (
  | { kind: "text"; text: string }
  | { kind: "choice"; choiceId: string }
  | { kind: "unsupported" }
);

export interface MenuRow {
  id: string;
  title: string;
  description: string;
}

/** Where replies go: WhatsApp in production, the terminal in the local demo. */
export interface Channel {
  sendText(to: string, text: string): Promise<void>;
  sendMenu(to: string, body: string, button: string, rows: MenuRow[]): Promise<void>;
  /** Marks the message as read and shows a typing indicator. */
  acknowledge(messageId: string): Promise<void>;
}

export interface AssistantReply {
  /** "handoff": the assistant does not know. "person": the customer asked for someone. */
  action: "answer" | "handoff" | "person";
  language: Language;
  text: string;
}

export interface Assistant {
  reply(message: string, history: Turn[]): Promise<AssistantReply>;
}

/** Alerts a human agent. Rejects if the alert could not be sent. */
export interface AgentNotifier {
  notify(customer: string, message: string): Promise<void>;
}

export interface Store {
  getSession(user: string): Promise<Session | null>;
  saveSession(user: string, session: Session): Promise<void>;
  /** True the first time an id is seen, false for repeats. */
  claimMessage(id: string): Promise<boolean>;
  /** Counts a message and returns how many the user sent in the current minute. */
  countMessage(user: string): Promise<number>;
  /** Remembers which customer an agent alert was about. */
  saveAlert(alertId: string, customer: string): Promise<void>;
  /** Returns the customer for an alert once, then forgets it. */
  takeAlert(alertId: string): Promise<string | null>;
  ping(): Promise<void>;
}
