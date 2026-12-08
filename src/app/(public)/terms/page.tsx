/**
 * @file src/app/(public)/terms/page.tsx
 * @description Terms of use; short template for an academic prototype.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

/* LEGAL NOTICE: This is a template for a terms of use document and should be reviewed against legal requirements. */

import type { Metadata } from "next";
import Link from "next/link";
import { GITHUB_REPO_URL } from "@/components/layout/app-footer";

export const metadata: Metadata = { title: "Terms of use" };

const LAST_UPDATED = "8 December 2026";

export default function TermsPage() {
  return (
    <article className="py-5 lg:col-8" aria-labelledby="terms-title">
      <h1 id="terms-title" className="fs-4xl fw-bold mb-2">
        Terms of use
      </h1>
      <p className="fg-2 mb-4">Last updated: {LAST_UPDATED}</p>

      <section className="mb-4" aria-labelledby="terms-about">
        <h2 id="terms-about" className="fs-xl fw-bold mb-2">1. About these terms</h2>
        <p>
          EngageTrack 2.0 is a student software-engineering project, built for teaching and assessment. By using it you
          agree to these terms. If you do not agree, please do not use the service.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="terms-accounts">
        <h2 id="terms-accounts" className="fs-xl fw-bold mb-2">2. Your account</h2>
        <ul>
          <li>Accounts are created by an administrator. You may only use the account you were given.</li>
          <li>Keep your password secret. Do not share your account or sign in as someone else.</li>
          <li>Tell your supervisor or an administrator if you think someone else has used your account.</li>
        </ul>
      </section>

      <section className="mb-4" aria-labelledby="terms-use">
        <h2 id="terms-use" className="fs-xl fw-bold mb-2">3. Acceptable use</h2>
        <p>You must not:</p>
        <ul>
          <li>try to reach pages, data or accounts you have not been given access to;</li>
          <li>interfere with the service, or attack or overload it;</li>
          <li>enter false contribution data, or try to change how others&rsquo; work is credited;</li>
          <li>upload anything unlawful, offensive or that you do not have the right to share.</li>
        </ul>
        <p>
          We may suspend or remove an account that breaks these rules. Misuse may also be reported under your
          institution&rsquo;s academic conduct rules.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="terms-data">
        <h2 id="terms-data" className="fs-xl fw-bold mb-2">4. Your data</h2>
        <p>
          How we collect and use personal data is described in our <Link href="/privacy">privacy policy</Link>.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="terms-warranty">
        <h2 id="terms-warranty" className="fs-xl fw-bold mb-2">5. No guarantee</h2>
        <p>
          The service is a prototype and is provided &ldquo;as is&rdquo;. It may be unavailable, change or be taken down
          at any time, and its data may be reset. Contribution figures are a guide for supervisors. They are not a
          final judgement of anyone&rsquo;s work. As far as the law allows, the project team is not liable for any loss
          that comes from using the service.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="terms-source">
        <h2 id="terms-source" className="fs-xl fw-bold mb-2">6. Source code</h2>
        <p>
          The source code is on{" "}
          <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a> and is covered by the licence
          in that repository.
        </p>
      </section>

      <section className="mb-4" aria-labelledby="terms-changes">
        <h2 id="terms-changes" className="fs-xl fw-bold mb-2">7. Changes</h2>
        <p>
          We may update these terms. When we do, we will change the date at the top of this page. Using the service
          after a change means you accept the new terms.
        </p>
      </section>
    </article>
  );
}
