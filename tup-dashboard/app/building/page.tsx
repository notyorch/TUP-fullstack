import { DashboardShell } from "@/components/dashboard/dashboard-shell"

export default function BuildingPage() {
  return (
    <DashboardShell title="">
      <div className="flex h-full min-h-[70vh] items-center justify-center">
        <div className="flex flex-col items-center gap-6 text-center">
          <svg
            viewBox="0 0 860 230"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full max-w-[680px]"
            aria-label="We're building this page"
          >
            <text
              x="430"
              y="96"
              textAnchor="middle"
              fontFamily="Space Grotesk, sans-serif"
              fontWeight="800"
              fontSize="84"
              letterSpacing="-3"
              fill="#FFFFFF"
            >
              We&apos;re building
            </text>
            <text
              x="430"
              y="196"
              textAnchor="middle"
              fontFamily="Space Grotesk, sans-serif"
              fontWeight="800"
              fontSize="84"
              letterSpacing="-3"
              fill="#00F5A0"
            >
              this page.
            </text>
          </svg>

          <p
            className="max-w-sm font-sans text-sm text-[#6B7570]"
            style={{ animation: "tup-fade-up 0.5s 0.2s both" }}
          >
            This section is under active development and will be available in a future release.
          </p>

          <a
            href="/"
            className="mt-2 rounded border border-[#232B27] bg-[#111613] px-4 py-2 font-sans text-sm font-medium text-[#9AA39D] transition-colors hover:border-[#00F5A0]/40 hover:text-[#00F5A0]"
            style={{ animation: "tup-fade-up 0.5s 0.35s both" }}
          >
            Back to Overview
          </a>
        </div>
      </div>
    </DashboardShell>
  )
}
