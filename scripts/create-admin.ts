/**
 * @file scripts/create-admin.ts
 * @description `pnpm auth:create-admin <email> "<Display name>"` creates an admin account on a fresh server
 *              The link is also printed here, so the first admin can be set up before email works.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 *
 * Production (Docker): docker compose run --rm app pnpm auth:create-admin admin@example.com "Admin"
 */
import { inviteUser } from "@/lib/auth/invite";
import { HttpError } from "@/lib/auth/http";

const [email, ...nameParts] = process.argv.slice(2);
const displayName = nameParts.join(" ").trim();

if (!email || !displayName) {
  console.error('Usage: pnpm auth:create-admin <email> "<Display name>"');
  process.exit(1);
}

inviteUser({ email, displayName, role: "admin" }, null)
  .then(({ email: created, mailed, link }) => {
    console.log(`[create-admin] admin account created for ${created}.`);
    console.log(mailed ? "[create-admin] a set-password link was emailed to them." : "[create-admin] the email could NOT be sent (check SMTP_* settings).");
    console.log(`[create-admin] set-password link (single use, keep it private):\n  ${link}`);
    process.exit(0);
  })
  .catch((err) => {
    console.error(err instanceof HttpError ? `[create-admin] ${err.message}` : err instanceof Error ? err.message : err);
    process.exit(1);
  });
