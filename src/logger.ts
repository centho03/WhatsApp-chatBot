import { pino } from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: ["*.headers.authorization", "err.config"],
});

export type Logger = Pick<typeof logger, "debug" | "info" | "warn" | "error">;

/** Phone numbers are personal data: logs only ever carry the last four digits. */
export const maskPhone = (phone: string): string => `***${phone.slice(-4)}`;
