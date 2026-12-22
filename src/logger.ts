import { pino } from "pino";

/**
 * Keeps only safe fields. Errors from HTTP libraries carry the whole request,
 * including the Authorization header, and must never be logged as they are.
 */
export function safeError(err: unknown): object {
  if (!(err instanceof Error)) return { message: String(err) };
  const { status, code } = err as { status?: unknown; code?: unknown };
  return { type: err.name, message: err.message, stack: err.stack, status, code };
}

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  serializers: { err: safeError },
});

export type Logger = Pick<typeof logger, "debug" | "info" | "warn" | "error">;

/** Phone numbers are personal data: logs only ever carry the last four digits. */
export const maskPhone = (phone: string): string => `***${phone.slice(-4)}`;
