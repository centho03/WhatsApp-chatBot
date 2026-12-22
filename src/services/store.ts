import type { Redis } from "ioredis";
import type { Session, Store } from "../types";

const SESSION_TTL = 4 * 60 * 60;
const MESSAGE_ID_TTL = 24 * 60 * 60;
const ALERT_TTL = 24 * 60 * 60;

export class RedisStore implements Store {
  constructor(private readonly redis: Redis) {}

  async getSession(user: string): Promise<Session | null> {
    const raw = await this.redis.get(`session:v2:${user}`);
    return raw ? (JSON.parse(raw) as Session) : null;
  }

  async saveSession(user: string, session: Session): Promise<void> {
    await this.redis.set(`session:v2:${user}`, JSON.stringify(session), "EX", SESSION_TTL);
  }

  async claimMessage(id: string): Promise<boolean> {
    return (await this.redis.set(`seen:${id}`, "1", "EX", MESSAGE_ID_TTL, "NX")) === "OK";
  }

  async countMessage(user: string): Promise<number> {
    const key = `rate:${user}:${Math.floor(Date.now() / 60_000)}`;
    const results = await this.redis.multi().incr(key).expire(key, 120).exec();
    return Number(results?.[0]?.[1] ?? 0);
  }

  async saveAlert(alertId: string, customer: string): Promise<void> {
    await this.redis.set(`alert:${alertId}`, customer, "EX", ALERT_TTL);
  }

  async takeAlert(alertId: string): Promise<string | null> {
    const results = await this.redis.multi().get(`alert:${alertId}`).del(`alert:${alertId}`).exec();
    return (results?.[0]?.[1] as string | null | undefined) ?? null;
  }

  async ping(): Promise<void> {
    await this.redis.ping();
  }
}

/** In-process store for tests and the terminal demo. Nothing expires. */
export class MemoryStore implements Store {
  private readonly sessions = new Map<string, Session>();
  private readonly seen = new Set<string>();
  private readonly counts = new Map<string, number>();
  private readonly alerts = new Map<string, string>();

  async getSession(user: string) {
    const session = this.sessions.get(user);
    return session ? structuredClone(session) : null;
  }
  async saveSession(user: string, session: Session) {
    this.sessions.set(user, structuredClone(session));
  }
  async claimMessage(id: string) {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }
  async countMessage(user: string) {
    const key = `${user}:${Math.floor(Date.now() / 60_000)}`;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return count;
  }
  async saveAlert(alertId: string, customer: string) {
    this.alerts.set(alertId, customer);
  }
  async takeAlert(alertId: string) {
    const customer = this.alerts.get(alertId) ?? null;
    this.alerts.delete(alertId);
    return customer;
  }
  async ping() {}
}
