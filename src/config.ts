import { z } from "zod";

const optional = z.string().trim().optional();
const required = z.string().trim().min(1);
const phone = z.string().trim().regex(/^\d{8,15}$/, "digits only, with country code and no +");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

    WHATSAPP_TOKEN: required,
    WHATSAPP_PHONE_NUMBER_ID: required,
    WHATSAPP_APP_SECRET: optional,
    WEBHOOK_VERIFY_TOKEN: required,
    GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v27.0"),

    AGENT_WHATSAPP_NUMBER: phone,
    AGENT_TEMPLATE_NAME: optional,
    AGENT_TEMPLATE_LANGUAGE: z.string().default("en"),

    REDIS_URL: required,

    GEMINI_API_KEY: required,
    GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
    GEMINI_FALLBACK_MODEL: z.string().default("gemini-3.1-flash-lite"),

    GOOGLE_DRIVE_FOLDER_ID: optional,
    GOOGLE_SERVICE_ACCOUNT_JSON: optional,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "development" && !env.WHATSAPP_APP_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["WHATSAPP_APP_SECRET"],
        message: "required to verify webhook signatures (optional only with NODE_ENV=development)",
      });
    }
    if (Boolean(env.GOOGLE_DRIVE_FOLDER_ID) !== Boolean(env.GOOGLE_SERVICE_ACCOUNT_JSON)) {
      ctx.addIssue({
        code: "custom",
        path: ["GOOGLE_DRIVE_FOLDER_ID"],
        message: "set both GOOGLE_DRIVE_FOLDER_ID and GOOGLE_SERVICE_ACCOUNT_JSON, or neither",
      });
    }
  });

export type Config = z.infer<typeof schema>;

/** Validates the environment once at startup, reporting every problem together. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // `KEY=` in an env file means "not set", not "set to an empty string".
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v?.trim()));
  const result = schema.safeParse(present);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid configuration:\n${problems.join("\n")}`);
  }
  return result.data;
}
