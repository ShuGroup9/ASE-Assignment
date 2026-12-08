import "server-only";
import { z } from "zod";
import { DATABASE_NAMES, databaseConfig, type DatabaseName } from "@/db/databases";

/**
 * Validated environment, checked once at start-up (src/instrumentation.ts).
 * Add new variables here AND to .env.example.
 */
const databaseUrlVars = Object.fromEntries(
  DATABASE_NAMES.map((name) => [databaseConfig(name).urlEnv, z.url().optional()]),
);

/** DEV/CI ONLY. Staging and production must set their own TOKEN_VAULT_KEY. */
export const DEV_TOKEN_VAULT_KEY = Buffer.from("dev-only-token-vault-key-32bytes").toString("base64");

const vaultKey = z
  .string()
  .refine((s) => Buffer.from(s, "base64").length === 32, "TOKEN_VAULT_KEY must be base64 of exactly 32 bytes")
  .optional();

const schema = z
  .object({
    DEPLOY_ENV: z.enum(["local", "ci", "staging", "production"]).default("local"),
    SMTP_HOST: z.string().default("localhost"),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    MAIL_FROM: z.string().default("ASE Assignment <no-reply@app.local>"),
    APP_BASE_URL: z.url().default("http://localhost:3000"),
    TOKEN_VAULT_KEY: vaultKey,
    // <NAME>_DATABASE_URL for every database in src/db/databases.ts
    ...databaseUrlVars,
  })
  .transform((raw) => {
    const vars = raw as Record<string, unknown>;
    const databaseUrls = Object.fromEntries(
      DATABASE_NAMES.map((name) => [name, vars[databaseConfig(name).urlEnv] as string | undefined]),
    ) as Record<DatabaseName, string | undefined>;
    return {
      DEPLOY_ENV: raw.DEPLOY_ENV,
      SMTP_HOST: raw.SMTP_HOST,
      SMTP_PORT: raw.SMTP_PORT,
      MAIL_FROM: raw.MAIL_FROM,
      APP_BASE_URL: raw.APP_BASE_URL,
      /** AES-256 key for OAuth tokens (src/lib/auth/token-vault.ts). Never log it. */
      TOKEN_VAULT_KEY: raw.TOKEN_VAULT_KEY,
      /** Connection string per database, e.g. databaseUrls.auth */
      databaseUrls,
    };
  });

export type AppEnv = z.infer<typeof schema>;

let cached: AppEnv | undefined;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const env = schema.parse(source);
  if (env.DEPLOY_ENV === "production") {
    const missing = DATABASE_NAMES.filter((name) => !env.databaseUrls[name]).map((name) => databaseConfig(name).urlEnv);
    if (missing.length > 0) {
      throw new Error(`Refusing to start: ${missing.join(", ")} must be set when DEPLOY_ENV=production.`);
    }
  }
  if (!env.TOKEN_VAULT_KEY) {
    if (env.DEPLOY_ENV === "staging" || env.DEPLOY_ENV === "production") {
      throw new Error(`Refusing to start: TOKEN_VAULT_KEY must be set when DEPLOY_ENV=${env.DEPLOY_ENV}.`);
    }
    env.TOKEN_VAULT_KEY = DEV_TOKEN_VAULT_KEY;
  }
  return env;
}

export function getEnv(): AppEnv {
  return (cached ??= loadEnv());
}
