/**
 * @file src/app/(public)/page.tsx
 * @description Public home page.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import Link from "next/link";

export default function Home() {
  return (
    <>
      <section className="py-5 lg:col-8" aria-labelledby="home-title">
        <h1 id="home-title" className="fs-4xl fw-bold mb-3">
          Fair credit for everyone in a group project
        </h1>
        <p className="fs-xl fg-2 mb-4">
          EngageTrack 2.0 tracks each student&rsquo;s contribution to group software projects, so supervisors can see who
          did what and help teams before problems grow.
        </p>
        <div className="d-flex flex-wrap gap-3">
          <Link className="btn-solid theme-primary" href="/sign-in">
            Sign in
          </Link>
        </div>
      </section>
    </>
  );
}
