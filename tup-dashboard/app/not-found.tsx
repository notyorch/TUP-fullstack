import Link from "next/link"

export default function NotFound() {
  return (
    <div className="dark flex min-h-screen flex-col items-center justify-center gap-8 bg-[#0A0F0D] px-6">
      <svg
        viewBox="0 0 520 190"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full max-w-[420px]"
        aria-label="404"
      >
        <text
          x="260"
          y="150"
          textAnchor="middle"
          fontFamily="Space Grotesk, sans-serif"
          fontWeight="800"
          fontSize="160"
          letterSpacing="-6"
          fill="#00F5A0"
        >
          404
        </text>
      </svg>

      <div className="flex flex-col items-center gap-3 text-center">
        <p className="font-sans text-lg font-semibold text-[#FFFFFF]">
          Page not found
        </p>
        <p className="max-w-xs font-sans text-sm text-[#6B7570]">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
      </div>

      <Link
        href="/"
        className="rounded border border-[#232B27] bg-[#111613] px-5 py-2.5 font-sans text-sm font-medium text-[#9AA39D] transition-colors hover:border-[#00F5A0]/40 hover:text-[#00F5A0]"
      >
        Back to Overview
      </Link>
    </div>
  )
}
