import "server-only";

export function requireDemoSupervisorAccess() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.DEPLOY_ENV !== "local" ||
    process.env.S2_DEMO_MODE !== "true"
  ) {
    throw new Error("Demo supervisor access is disabled");
  }
}