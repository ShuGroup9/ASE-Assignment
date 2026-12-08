/**
 * @file src/app/(public)/privacy/page.tsx
 * @description Privacy policy; template based on the UK GDPR transparency headings (ICO guidance).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

/* LEGAL NOTICE: This is a template for a privacy policy and should be reviewed against legal requirements. */

import type { Metadata } from "next";
import Link from "next/link";
import { DELETION_GRACE_DAYS, RESET_TOKEN_TTL_MS } from "@/lib/auth/config";
import { GITHUB_REPO_URL } from "@/components/layout/app-footer";

export const metadata: Metadata = { title: "Privacy policy" };

const LAST_UPDATED = "8 December 2026";

export default function PrivacyPage() {
  return (
    <article className="py-5 lg:col-8" aria-labelledby="privacy-title">
      <h1 id="privacy-title" className="fs-4xl fw-bold mb-2">
        Privacy policy
      </h1>
      <p className="fg-2 mb-4">Last updated: {LAST_UPDATED}</p>

      <section className="mb-4" aria-labelledby="privacy-who">
        <h2 id="privacy-who" className="fs-xl fw-bold mb-2">1. Who we are</h2>
        <p>
          EngageTrack 2.0 is a student software-engineering project. It is built and run by the project team for
          teaching and assessment. It is not a commercial service. The team is responsible for the personal data
          described here. To contact us, open an issue on our{" "}
          <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">GitHub repository</a>, or ask your module
          supervisor.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="privacy-what">
        <h2 id="privacy-what" className="fs-xl fw-bold mb-2">2. What we collect</h2>
        <ul>
          <li>
            <strong>Account details:</strong> your name, email address and role (student, supervisor or administrator).
            We do not store your password. We store a one-way hash of it.
          </li>
          <li>
            <strong>Project activity:</strong> the teams and projects you belong to, and your contributions to them.
            Supervisors use this to see who did what.
          </li>
          <li>
            <strong>Linked accounts:</strong> if you connect GitHub or Trello, we store the access token. We encrypt it
            before we save it.
          </li>
          <li>
            <strong>Security records:</strong> when you sign in or out, failed sign-in attempts, and actions such as
            role changes or password resets. Failed attempts are stored against a hash of the email address, not the
            address itself.
          </li>
        </ul>
      </section>

      <section className="mb-4" aria-labelledby="privacy-why">
        <h2 id="privacy-why" className="fs-xl fw-bold mb-2">3. Why we use it</h2>
        <ul>
          <li>To sign you in and keep your account secure.</li>
          <li>To show you and your supervisor each member&rsquo;s contribution to a group project.</li>
          <li>To alert supervisors when a team may need help.</li>
          <li>To find and investigate misuse of the service.</li>
        </ul>
        <p>
          We use your data because the service is part of your course (public task / legitimate interests). We do not
          use it for marketing. We do not sell it or share it with advertisers.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="privacy-cookies">
        <h2 id="privacy-cookies" className="fs-xl fw-bold mb-2">4. Cookies</h2>
        <p>
          We set one cookie when you sign in. It keeps you signed in, and the service cannot work without it, so we do
          not ask for consent. It ends when you sign out or your session times out. We do not use analytics or
          advertising cookies.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="privacy-keep">
        <h2 id="privacy-keep" className="fs-xl fw-bold mb-2">5. How long we keep it</h2>
        <ul>
          <li>Sessions: deleted once they expire, and at most 24 hours after you sign in.</li>
          <li>Failed sign-in records: deleted after one day.</li>
          <li>
            Password-reset links: expire after {RESET_TOKEN_TTL_MS / 60000} minutes and are then deleted.
          </li>
          <li>
            Your account: when an administrator deletes it, we wait {DELETION_GRACE_DAYS} days in case it was a
            mistake. After that we erase your personal details.
          </li>
          <li>Security records are kept for the life of the project so that misuse can be investigated.</li>
        </ul>
      </section>

      <section className="mb-4" aria-labelledby="privacy-share">
        <h2 id="privacy-share" className="fs-xl fw-bold mb-2">6. Who can see it</h2>
        <p>
          Your supervisors can see your project activity. Administrators can see account details and security records.
          Other students can see only what is shared within your own team. We share data with no one else, unless the
          law requires it.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="privacy-rights">
        <h2 id="privacy-rights" className="fs-xl fw-bold mb-2">7. Your rights</h2>
        <p>
          Under UK data protection law you can ask to see, correct or delete your data, or object to how we use it. To
          ask, contact us as described in section 1. If you are unhappy with our answer, you can complain to the
          Information Commissioner&rsquo;s Office (ICO).
        </p>
      </section>

      <section className="mb-4" aria-labelledby="privacy-changes">
        <h2 id="privacy-changes" className="fs-xl fw-bold mb-2">8. Changes to this policy</h2>
        <p>
          If we change this policy, we will update the date at the top of this page. See also our{" "}
          <Link href="/terms">terms of use</Link>.
        </p>
      </section>
    </article>
  );
}
