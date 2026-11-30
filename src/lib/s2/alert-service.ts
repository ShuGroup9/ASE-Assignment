export type AlertLevel = "Red" | "Amber" | "Green";

export function getAlertLevel(
  commits: number,
  redThreshold: number,
  greenThreshold: number
): AlertLevel {
  if (commits < redThreshold) {
    return "Red";
  }

  if (commits < greenThreshold) {
    return "Amber";
  }

  return "Green";
}