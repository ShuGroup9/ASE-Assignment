import "server-only";
import nodemailer from "nodemailer";
import { getEnv } from "./env";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface MailerConfig {
  host: string;
  port: number;
  from: string;
  /** TLS from the first byte (port 465). Default false: plain, upgraded with STARTTLS when the server offers it. */
  secure?: boolean;
  /** SMTP login */
  user?: string;
  pass?: string;
}

/** Build a mailer for an SMTP server. Tests pass the Testcontainers Mailpit host/port. */
export function createMailer(config: MailerConfig) {
  const withLogin = Boolean(config.user && config.pass);
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure ?? false,
    // Never send a password in clear text: with a login, STARTTLS is mandatory (and the certificate is verified).
    requireTLS: withLogin && !config.secure,
    auth: withLogin ? { user: config.user, pass: config.pass } : undefined,
  });
  return {
    send: (message: MailMessage) => transport.sendMail({ from: config.from, ...message }),
  };
}

/** Sends email using the app's SMTP settings. In dev/CI this is Mailpit; see http://localhost:8025. */
export async function sendMail(message: MailMessage) {
  const env = getEnv();
  await createMailer({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    from: env.MAIL_FROM,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  }).send(message);
}
