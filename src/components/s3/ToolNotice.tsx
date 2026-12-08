/**
 * @file src/components/s3/ToolNotice.tsx
 * @description What a tool collects, what it doesn't, why, what access it asks for and how long data is kept.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { ToolNotice as Notice } from "@/lib/s3/providers";

export function ToolNotice({ notice, headingLevel = 3 }: { notice: Notice; headingLevel?: 3 | 4 }) {
  const H = `h${headingLevel}` as "h3" | "h4";
  return (
    <div className="tool-notice">
      <H className="h6">What EngageTrack collects from {notice.name}</H>
      <ul>
        {notice.collects.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <H className="h6">What it does not collect</H>
      <ul>
        {notice.notCollected.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <H className="h6">Why</H>
      <p>{notice.why}</p>
      <H className="h6">Access requested</H>
      <p>{notice.access}</p>
      <H className="h6">How long it is kept</H>
      <p className="mb-0">{notice.retention}</p>
    </div>
  );
}

export default ToolNotice;
