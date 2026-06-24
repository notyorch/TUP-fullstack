"use client"

import Link from "next/link"
import { ArrowRight, BookOpen, Code2, Shield, Zap } from "lucide-react"

const SETUP_GUIDE_URL = "https://github.com/your-org/tup#getting-started"

const steps = [
  {
    icon: Code2,
    title: "Install the collector",
    description: "Add the TUP collector to your AI application. One import, zero config changes.",
    code: "pip install tup-collector",
  },
  {
    icon: Shield,
    title: "Point it at your manager",
    description: "Set the manager URL in your environment and the collector does the rest.",
    code: "TUP_MANAGER_URL=http://your-manager:55000",
  },
  {
    icon: Zap,
    title: "Make an AI call",
    description: "Your first prompt goes through TUP. Rules evaluate, alerts fire, data appears here.",
    code: "ollama.chat(model='llama3', ...)  # auto-instrumented",
  },
]

export function FirstRunPanel() {
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-[#232B27] bg-[#111613] p-8">
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#00F5A0]/10">
                <Shield className="size-4 text-[#00F5A0]" />
              </div>
              <span className="text-[11px] font-medium uppercase tracking-widest text-[#00F5A0]">
                Platform ready
              </span>
            </div>
            <h2 className="font-heading text-2xl font-bold text-white">
              Deploy your first agent
            </h2>
            <p className="max-w-lg text-sm text-[#6B7570]">
              TUP is running and waiting for telemetry. Connect a collector to your AI app and
              this dashboard will populate with real detection data in seconds.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Link
              href={SETUP_GUIDE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-[#232B27] bg-[#161C19] px-4 py-2.5 text-sm font-medium text-[#9AA39D] transition-colors hover:border-[#00F5A0]/30 hover:text-[#00F5A0]"
            >
              <BookOpen className="size-4" />
              Setup guide
              <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href="/sandbox"
              className="inline-flex items-center gap-2 rounded-lg bg-[#00F5A0] px-4 py-2.5 text-sm font-bold text-[#0A0F0D] transition-opacity hover:opacity-90"
            >
              Try in Sandbox
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {steps.map((step, i) => {
          const Icon = step.icon
          return (
            <div key={i} className="rounded-xl border border-[#232B27] bg-[#111613] p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-lg bg-[#161C19]">
                  <Icon className="size-4 text-[#9AA39D]" />
                </div>
                <span className="text-[11px] font-medium uppercase tracking-widest text-[#6B7570]">
                  Step {i + 1}
                </span>
              </div>
              <h3 className="mb-1.5 font-heading text-sm font-semibold text-white">{step.title}</h3>
              <p className="mb-4 text-[12px] leading-relaxed text-[#6B7570]">{step.description}</p>
              <div className="rounded-lg border border-[#232B27] bg-[#0A0F0D] px-3 py-2">
                <code className="font-mono text-[11px] text-[#00F5A0]">{step.code}</code>
              </div>
            </div>
          )
        })}
      </div>

      <div className="rounded-xl border border-[#232B27] bg-[#111613] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-white">Want to test without a real app?</p>
            <p className="mt-0.5 text-[12px] text-[#6B7570]">
              The Rule Sandbox lets you fire attack prompts through the detection engine instantly.
            </p>
          </div>
          <Link
            href="/sandbox"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#232B27] bg-[#161C19] px-4 py-2 text-sm font-medium text-[#9AA39D] transition-colors hover:border-[#00F5A0]/30 hover:text-[#00F5A0]"
          >
            Open Sandbox
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </div>
  )
}
