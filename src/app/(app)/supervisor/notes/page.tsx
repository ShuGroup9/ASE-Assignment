import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Supervisor Notes" };

export default async function Page() {
  await requirePageSession();
  redirect("/supervisor/activity");
}
