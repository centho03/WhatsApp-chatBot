import Redis from "ioredis";
import { UserSession, UserState } from "../types";

const redis = new Redis(process.env.REDIS_URL as string);

const SESSION_TTL = 60 * 60 * 4; // 4 hours — user gets fresh welcome after being away 4+ hours

export async function getSession(phone: string): Promise<UserSession | null> {
  const data = await redis.get(`session:${phone}`);
  if (!data) return null;
  return JSON.parse(data) as UserSession;
}

export async function setSession(
  phone: string,
  session: UserSession
): Promise<void> {
  await redis.set(
    `session:${phone}`,
    JSON.stringify(session),
    "EX",
    SESSION_TTL
  );
}

export async function updateState(
  phone: string,
  state: UserState
): Promise<void> {
  const session = await getSession(phone);
  if (session) {
    await setSession(phone, { ...session, state });
  }
}

export async function clearSession(phone: string): Promise<void> {
  await redis.del(`session:${phone}`);
}
