/** EXAMPLE unit test; pure logic, no database or browser. */
import { describe, expect, it } from "vitest";
import { loadEnv } from "@/lib/env";

const allDatabases = {
  AUTH_DATABASE_URL: "postgres://auth_app:x@db:5432/auth_db",
  SESSION_DATABASE_URL: "postgres://session_app:x@db:5432/session_db",
  ENGAGEMENT_DATABASE_URL: "postgres://engagement_app:x@db:5432/engagement_db",
};

describe("loadEnv", () => {
  it("applies defaults for local development", () => {
    const env = loadEnv({});
    expect(env.DEPLOY_ENV).toBe("local");
    expect(env.SMTP_PORT).toBe(1025);
  });

  it("collects one connection string per database", () => {
    expect(loadEnv(allDatabases).databaseUrls).toEqual({
      auth: allDatabases.AUTH_DATABASE_URL,
      session: allDatabases.SESSION_DATABASE_URL,
      engagement: allDatabases.ENGAGEMENT_DATABASE_URL,
    });
  });

  it("refuses to start in production unless every database is configured", () => {
    const { SESSION_DATABASE_URL: _missing, ...partial } = allDatabases;
    expect(() => loadEnv({ DEPLOY_ENV: "production", ...partial })).toThrow(/SESSION_DATABASE_URL/);
    expect(loadEnv({ DEPLOY_ENV: "production", ...allDatabases, TOKEN_VAULT_KEY: Buffer.alloc(32).toString("base64") }).DEPLOY_ENV).toBe("production");
  });

  it("uses a dev token vault key locally but requires one in staging and production", () => {
    expect(Buffer.from(loadEnv({}).TOKEN_VAULT_KEY!, "base64")).toHaveLength(32);
    expect(() => loadEnv({ DEPLOY_ENV: "staging" })).toThrow(/TOKEN_VAULT_KEY/);
    expect(() => loadEnv({ DEPLOY_ENV: "production", ...allDatabases })).toThrow(/TOKEN_VAULT_KEY/);
    const key = Buffer.alloc(32, 7).toString("base64");
    expect(loadEnv({ DEPLOY_ENV: "production", ...allDatabases, TOKEN_VAULT_KEY: key }).TOKEN_VAULT_KEY).toBe(key);
  });

  it("rejects a token vault key that is not 32 bytes", () => {
    expect(() => loadEnv({ TOKEN_VAULT_KEY: Buffer.alloc(16).toString("base64") })).toThrow(/32 bytes/);
  });

  it("reads SMTP TLS and login settings, and needs both parts of a login", () => {
    expect(loadEnv({})).toMatchObject({ SMTP_SECURE: false, SMTP_USER: undefined, SMTP_PASS: undefined });
    expect(loadEnv({ SMTP_SECURE: "true", SMTP_USER: "no-reply@example.com", SMTP_PASS: "secret" })).toMatchObject({
      SMTP_SECURE: true,
      SMTP_USER: "no-reply@example.com",
      SMTP_PASS: "secret",
    });
    expect(loadEnv({ SMTP_USER: "", SMTP_PASS: "" }).SMTP_USER).toBeUndefined();
    expect(() => loadEnv({ SMTP_USER: "no-reply@example.com" })).toThrow(/SMTP_USER and SMTP_PASS/);
    expect(() => loadEnv({ SMTP_PASS: "secret" })).toThrow(/SMTP_USER and SMTP_PASS/);
  });

  it("rejects an unknown DEPLOY_ENV (typo protection)", () => {
    expect(() => loadEnv({ DEPLOY_ENV: "prod" })).toThrow();
  });

  it("treats blank S3 settings as unset", () => {
    const env = loadEnv({ GITHUB_CLIENT_ID: "", TRELLO_API_KEY: "", S3_SYNC_INTERVAL_MINUTES: "" });
    expect(env.GITHUB_CLIENT_ID).toBeUndefined();
    expect(env.TRELLO_API_KEY).toBeUndefined();
    expect(env.S3_SYNC_INTERVAL_MINUTES).toBeUndefined();
    expect(loadEnv({ S3_SYNC_INTERVAL_MINUTES: "30" }).S3_SYNC_INTERVAL_MINUTES).toBe(30);
    expect(() => loadEnv({ S3_SYNC_INTERVAL_MINUTES: "1" })).toThrow();
  });

  it("fakes GitHub/Trello only in demo mode on local or ci", () => {
    expect(loadEnv({}).S3_FAKE_TOOLS).toBe(false);
    expect(loadEnv({ S2_DEMO_MODE: "true" }).S3_FAKE_TOOLS).toBe(true);
    expect(loadEnv({ DEPLOY_ENV: "ci", S2_DEMO_MODE: "true" }).S3_FAKE_TOOLS).toBe(true);
    expect(loadEnv({ DEPLOY_ENV: "production", ...allDatabases, TOKEN_VAULT_KEY: Buffer.alloc(32).toString("base64"), S2_DEMO_MODE: "true" }).S3_FAKE_TOOLS).toBe(false);
  });
});
