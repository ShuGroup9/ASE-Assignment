/**
 * @file src/components/layout/app-footer.tsx
 * @description Small app footer shown under every page.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

export interface AppFooterProps {
  productName?: string;
  /** Defaults to the current year; tests pass a fixed one. */
  year?: number;
}

export function AppFooter({ productName = "EngageTrack 2.0", year = new Date().getFullYear() }: AppFooterProps) {
  return (
    <footer className="border-top bg-1 fg-2 fs-sm mt-auto">
      <div className="container py-3 d-flex flex-wrap justify-content-between gap-2">
        <span>
          &copy; {year} {productName}
        </span>
        {/* privacy policy, github */}
      </div>
    </footer>
  );
}

export default AppFooter;
