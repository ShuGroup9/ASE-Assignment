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

/** `KEY=` in an env file means "not set". */
const blankAsUnset = <T extends z.ZodType>(inner: T) => z.preprocess((v) => (v === "" ? undefined : v), inner);

const schema = z
  .object({
    DEPLOY_ENV: z.enum(["local", "ci", "staging", "production"]).default("local"),
    SMTP_HOST: z.string().default("localhost"),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    /** true = TLS from the first byte (port 465). false = plain, upgraded with STARTTLS when offered (25/587). */
    SMTP_SECURE: blankAsUnset(z.stringbool().default(false)),
    /** SMTP login. When set, the password is only ever sent over TLS (STARTTLS is required). */
    SMTP_USER: blankAsUnset(z.string().optional()),
    SMTP_PASS: blankAsUnset(z.string().optional()),
    MAIL_FROM: z.string().default("ASE Assignment <no-reply@app.local>"),
    APP_BASE_URL: z.url().default("http://localhost:3000"),
    TOKEN_VAULT_KEY: vaultKey,
    // S3 tool connections. Without the provider keys that tool can't be connected (unless in demo mode).
    GITHUB_CLIENT_ID: blankAsUnset(z.string().optional()),
    GITHUB_CLIENT_SECRET: blankAsUnset(z.string().optional()),
    TRELLO_API_KEY: blankAsUnset(z.string().optional()),
    /** Minutes between scheduled syncs inside the app server; unset = no in-app schedule (use `pnpm s3:sync`). */
    S3_SYNC_INTERVAL_MINUTES: blankAsUnset(z.coerce.number().int().min(5).optional()),
    /** Demo mode: no real GitHub/Trello calls (S3 uses generated activity), no real emails. Local/CI only. */
    S2_DEMO_MODE: blankAsUnset(z.stringbool().default(false)),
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
      SMTP_SECURE: raw.SMTP_SECURE,
      SMTP_USER: raw.SMTP_USER,
      /** Never log it. */
      SMTP_PASS: raw.SMTP_PASS,
      MAIL_FROM: raw.MAIL_FROM,
      APP_BASE_URL: raw.APP_BASE_URL,
      /** AES-256 key for OAuth tokens (src/lib/auth/token-vault.ts). Never log it. */
      TOKEN_VAULT_KEY: raw.TOKEN_VAULT_KEY,
      GITHUB_CLIENT_ID: raw.GITHUB_CLIENT_ID,
      GITHUB_CLIENT_SECRET: raw.GITHUB_CLIENT_SECRET,
      TRELLO_API_KEY: raw.TRELLO_API_KEY,
      S3_SYNC_INTERVAL_MINUTES: raw.S3_SYNC_INTERVAL_MINUTES,
      /** S3 fakes GitHub/Trello only in demo mode on local/ci; never on staging/production. */
      S3_FAKE_TOOLS: raw.S2_DEMO_MODE && (raw.DEPLOY_ENV === "local" || raw.DEPLOY_ENV === "ci"),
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
  if (!!env.SMTP_USER !== !!env.SMTP_PASS) {
    throw new Error("Refusing to start: set both SMTP_USER and SMTP_PASS, or neither.");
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
