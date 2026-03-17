// Shape of the full payload Meta sends to our webhook
export interface WhatsAppWebhookPayload {
  object: string;
  entry: Entry[];
}

export interface Entry {
  id: string;
  changes: Change[];
}

export interface Change {
  value: ChangeValue;
  field: string;
}

export interface ChangeValue {
  messaging_product: string;
  metadata: { display_phone_number: string; phone_number_id: string };
  contacts?: Contact[];
  messages?: IncomingMessage[];
  statuses?: MessageStatus[];
}

export interface Contact {
  profile: { name: string };
  wa_id: string;
}

export interface IncomingMessage {
  from: string;         // customer's phone number e.g. "250788123456"
  id: string;           // unique message ID
  timestamp: string;
  type: "text" | "interactive" | "image" | "audio" | "document" | "unknown";
  text?: { body: string };
  interactive?: {
    type: "button_reply" | "list_reply";
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string; description?: string };
  };
}

export interface MessageStatus {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: string;
  recipient_id: string;
}

// All possible states a user can be in during a conversation
export type UserState = "AWAITING_MENU" | "ESCALATED";

export interface UserSession {
  state: UserState;
  // "unknown" until the customer types their first free-text message;
  // AI detects it automatically and updates the session
  language: "en" | "rw" | "unknown";
}
