/**
 * @file src/components/s3/format.ts
 * @description Date formatting for S3 views (fixed en-GB, UTC, so server and browser render the same text).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const formatDateTime = (d: Date | string) => `${dateTime.format(new Date(d))} UTC`;
export const formatDay = (d: Date | string) => day.format(new Date(d));
export const dayKey = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

/** "just now", "12 minutes ago", "3 hours ago", "2 days ago". */
export function timeAgo(d: Date | string, now: Date = new Date()): string {
  const minutes = Math.round((now.getTime() - new Date(d).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
