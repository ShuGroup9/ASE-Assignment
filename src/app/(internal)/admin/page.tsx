/**
 * @file src/app/(internal)/admin/page.tsx
 * @description Admin homepage; card links to the Users, Teams and Audit log pages.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import Link from "next/link";

const SECTIONS = [
  {
    href: "/admin/users",
    title: "Users",
    description: "Invite new users, search for users, change their roles and send password reset links.",
  },
  {
    href: "/admin/teams",
    title: "Teams",
    description: "Create projects and teams, and choose which students and supervisors are in each team.",
  },
  {
    href: "/admin/audit",
    title: "Audit log",
    description: "Review recorded activity, filtered by user, action or date.",
  },
];

export default function AdminHomePage() {
  return (
    <>
      <h1 className="mb-4">Admin</h1>
      <div className="row g-5">
        {SECTIONS.map(({ href, title, description }) => (
          <div className="col-12 md:col-6" key={href}>
            <div className="card card-action h-100">
              <div className="card-body">
                <h2 className="h4">
                  <Link className="stretched-link text-decoration-none" href={href}>
                    {title}
                  </Link>
                </h2>
                <p className="mb-0">{description}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
