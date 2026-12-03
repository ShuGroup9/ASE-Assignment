import "server-only";

export function getDemoSupervisorId(): string {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.DEPLOY_ENV !== "local" ||
    process.env.S2_DEMO_MODE !== "true"
  ) {
    throw new Error("Demo supervisor access is disabled");
  }

  return "00000000-0000-4000-8000-000000000101";
}