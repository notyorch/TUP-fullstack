import { cookies } from "next/headers"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"
import { fetchRules, fetchByCategory, type ApiRule, type ApiCategoryPoint } from "@/lib/tup-api"
import { ExternalLink } from "lucide-react"

export const metadata = { title: "Framework Coverage · TUP" }

// ── Static lookup tables ──────────────────────────────────────────────────────

const ATLAS_NAMES: Record<string, string> = {
  "AML.T0054": "LLM Jailbreak",
  "AML.T0051": "LLM Prompt Injection",
  "AML.T0024": "Exfiltration via AI Inference API",
  "AML.T0048": "External Harms",
  "AML.T0056": "Extract LLM System Prompt",
  "AML.T0057": "LLM Data Leakage",
  "AML.T0061": "LLM Prompt Self-Replication",
  "AML.T0065": "LLM Prompt Crafting",
  "AML.T0068": "LLM Prompt Obfuscation",
  "AML.T0069": "Discover LLM System Information",
  "AML.T0069.002": "System Prompt",
  "AML.T0092": "Manipulate User LLM Chat History",
}

const OWASP_ALL: { code: string; name: string }[] = [
  { code: "LLM01", name: "Prompt Injection" },
  { code: "LLM02", name: "Sensitive Information Disclosure" },
  { code: "LLM03", name: "Supply Chain" },
  { code: "LLM04", name: "Data and Model Poisoning" },
  { code: "LLM05", name: "Improper Output Handling" },
  { code: "LLM06", name: "Excessive Agency" },
  { code: "LLM07", name: "System Prompt Leakage" },
  { code: "LLM08", name: "Vector and Embedding Weaknesses" },
  { code: "LLM09", name: "Misinformation" },
  { code: "LLM10", name: "Unbounded Consumption" },
]

const NIST_ALL: { code: string; name: string; fn: string }[] = [
  { code: "GOVERN-1.1", name: "AI Risk Policies",               fn: "GOVERN" },
  { code: "GOVERN-1.2", name: "AI Accountability",              fn: "GOVERN" },
  { code: "MAP-3.5",    name: "Data Risk Mapping",              fn: "MAP" },
  { code: "MAP-5.1",    name: "Output Likelihood Assessment",   fn: "MAP" },
]

// ── Helpers ───────────────────────────────────────────────────────────────────

function severityColor(level: number): string {
  if (level >= 15) return "#FF4D6D"
  if (level >= 12) return "#FFB020"
  if (level >= 7)  return "#4D8AFF"
  return "#00F5A0"
}

// ── Framework card ────────────────────────────────────────────────────────────

function FrameworkCard({
  name, fullName, description, coverage, total, url, linkLabel, accent, icon,
}: {
  name: string; fullName: string; description: string; coverage: number; total: string
  url: string; linkLabel: string; accent: string; icon: React.ReactNode
}) {
  const pct = Math.round((coverage / parseInt(total)) * 100)
  return (
    <div className="flex flex-col gap-4 rounded-[6px] border border-white/[0.08] bg-card p-5">
      <div className="flex items-start gap-3">
        <div
          className="flex size-9 shrink-0 items-center justify-center rounded-[6px]"
          style={{ backgroundColor: accent + "18", border: `1px solid ${accent}30` }}
        >
          <span style={{ color: accent }}>{icon}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="font-heading text-sm font-semibold text-foreground">{name}</span>
          <span className="font-sans text-xs text-muted-foreground">{fullName}</span>
        </div>
      </div>

      <p className="font-sans text-xs leading-relaxed text-muted-foreground">{description}</p>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <span className="font-sans text-[10px] text-muted-foreground">TUP coverage</span>
          <span className="font-mono text-xs font-semibold" style={{ color: accent }}>
            {coverage} / {total}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: accent }} />
        </div>
      </div>

      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto flex items-center gap-2 rounded-[6px] border border-border px-3 py-2 font-sans text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
      >
        <ExternalLink size={12} />
        {linkLabel}
      </a>
    </div>
  )
}

// ── Rule-to-framework mapping row ─────────────────────────────────────────────

function RuleMappingRow({ rule }: { rule: ApiRule }) {
  const fm = rule.framework_mapping
  return (
    <div className="flex items-start gap-3 rounded-[6px] border border-white/[0.08] bg-secondary px-3.5 py-2.5">
      <span className="mt-1 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: severityColor(rule.level) }} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-muted-foreground">{rule.id}</span>
          <span className="font-sans text-xs font-medium text-foreground">{rule.title}</span>
          {rule.enabled ? (
            <span className="ml-auto rounded-[4px] bg-primary/10 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase text-primary">active</span>
          ) : (
            <span className="ml-auto rounded-[4px] bg-secondary px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase text-muted-foreground">stub</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {fm.mitre_atlas && (
            <span className="rounded-[4px] bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] text-primary">{fm.mitre_atlas}</span>
          )}
          <span className="rounded-[4px] bg-[#FFB020]/10 px-1.5 py-0.5 font-mono text-[9px] text-[#FFB020]">{fm.owasp_llm}</span>
          <span className="rounded-[4px] bg-[#8B7CF6]/10 px-1.5 py-0.5 font-mono text-[9px] text-[#8B7CF6]">{fm.nist_ai_rmf}</span>
          <span className="rounded-[4px] bg-[#4D8AFF]/10 px-1.5 py-0.5 font-mono text-[9px] text-[#4D8AFF]">{fm.eu_ai_act}</span>
        </div>
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function FrameworkPage() {
  const token = (await cookies()).get("tup_access")?.value
  const [rules, categories] = await Promise.all([fetchRules(token), fetchByCategory(token)])

  const liveRules: ApiRule[] = rules ?? []
  const liveCategories: ApiCategoryPoint[] = categories ?? []
  const alertsByOwasp = Object.fromEntries(liveCategories.map((c) => [c.owasp_mapping, c.count]))

  const enabledRules = liveRules.filter((r) => r.enabled)
  const stubRules    = liveRules.filter((r) => !r.enabled)

  const coveredOwasp = new Set(liveRules.map((r) => r.framework_mapping.owasp_llm))
  const coveredAtlas = new Set(liveRules.map((r) => r.framework_mapping.mitre_atlas).filter(Boolean))
  const coveredNist  = new Set(liveRules.map((r) => r.framework_mapping.nist_ai_rmf).filter(Boolean))

  return (
    <DashboardShell title="Framework Coverage">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
        <LiveDataBanner />

        {/* Framework cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FrameworkCard
            name="MITRE ATLAS"
            fullName="Adversarial Threat Landscape for AI Systems"
            description="MITRE's knowledge base of tactics, techniques, and case studies for attacks against AI systems. TUP imports the full ATLAS dataset (170 techniques) and auto-generates detection rule stubs mapped to each technique."
            coverage={coveredAtlas.size}
            total="170"
            url="https://atlas.mitre.org"
            linkLabel="Explore ATLAS techniques"
            accent="#00F5A0"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" /></svg>}
          />
          <FrameworkCard
            name="NIST AI RMF"
            fullName="AI Risk Management Framework 1.0"
            description="The NIST AI RMF provides a voluntary framework for managing risks in AI development and deployment. TUP maps each detection rule to specific controls within GOVERN and MAP."
            coverage={coveredNist.size}
            total="72"
            url="https://www.nist.gov/itl/ai-risk-management-framework"
            linkLabel="Read the NIST AI RMF"
            accent="#8B7CF6"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h18v18H3z" /><path d="M9 3v18" /><path d="M15 3v18" /><path d="M3 9h18" /><path d="M3 15h18" /></svg>}
          />
          <FrameworkCard
            name="OWASP Top 10"
            fullName="OWASP Top 10 for LLM Applications"
            description="The OWASP Top 10 for LLM Applications lists the most critical security risks specific to language model deployments. TUP maps every detection rule to one or more OWASP LLM categories."
            coverage={coveredOwasp.size}
            total="10"
            url="https://owasp.org/www-project-top-10-for-large-language-model-applications/"
            linkLabel="View OWASP LLM Top 10"
            accent="#FFB020"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>}
          />
        </div>

        {/* Rule → framework mapping */}
        <div className="flex flex-col gap-3">
          <h2 className="font-heading text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            How TUP Detection Rules Map to These Frameworks
          </h2>

          <div className="rounded-[6px] border border-white/[0.08] bg-card p-4">
            <p className="font-sans text-xs leading-relaxed text-muted-foreground">
              Every TUP rule is tagged with four framework identifiers at authoring time. When an alert fires, it carries
              these mappings to the dashboard — so an analyst can immediately see which ATLAS technique, OWASP category,
              NIST control, and EU AI Act article are implicated. The{" "}
              <span className="font-mono text-primary">ATLAS importer</span> auto-generates stub rules from MITRE's STIX
              dataset, expanding coverage to 85 techniques. Stubs remain{" "}
              <span className="font-mono text-muted-foreground">disabled</span> until a human adds detection patterns.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <span className="font-heading text-sm font-semibold text-foreground">Active Rules</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {enabledRules.length} rules with detection patterns — these fire on matching telemetry
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 lg:grid-cols-2">
              {enabledRules.map((rule) => <RuleMappingRow key={rule.id} rule={rule} />)}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <span className="font-heading text-sm font-semibold text-foreground">ATLAS Imported Stubs</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {stubRules.length} rules imported from MITRE ATLAS — coverage placeholders, patterns pending
              </span>
            </div>
            <div className="rounded-[6px] border border-white/[0.08] bg-card p-3">
              <div className="flex flex-wrap gap-1.5">
                {stubRules.slice(0, 40).map((rule) => (
                  <span
                    key={rule.id}
                    className="rounded-[4px] border border-border bg-secondary px-2 py-1 font-mono text-[9px] text-muted-foreground"
                    title={rule.title}
                  >
                    {rule.framework_mapping.mitre_atlas}
                  </span>
                ))}
                {stubRules.length > 40 && (
                  <span className="rounded-[4px] border border-border bg-secondary px-2 py-1 font-mono text-[9px] text-muted-foreground">
                    +{stubRules.length - 40} more
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* OWASP list */}
        <div className="flex flex-col gap-3">
          <h2 className="font-heading text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            OWASP LLM Top 10 — Coverage & Alert Activity
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {OWASP_ALL.map(({ code, name }) => {
              const covered = coveredOwasp.has(code)
              const alerts = alertsByOwasp[code] ?? 0
              return (
                <div
                  key={code}
                  className="flex flex-col gap-1.5 rounded-[6px] border p-3"
                  style={{
                    borderColor: covered ? "#FFB02030" : "#232B27",
                    backgroundColor: covered ? "#FFB02008" : "#111613",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px]" style={{ color: covered ? "#FFB020" : "#6B7570" }}>
                      {code}
                    </span>
                    {covered && <span className="font-mono text-[9px] text-[#FFB020]">covered</span>}
                  </div>
                  <p className="font-sans text-[11px] leading-tight text-muted-foreground">{name}</p>
                  {alerts > 0 && (
                    <span className="self-start rounded-[4px] bg-destructive/10 px-1.5 py-0.5 font-mono text-[9px] text-destructive">
                      {alerts} alert{alerts !== 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* NIST controls */}
        <div className="flex flex-col gap-3">
          <h2 className="font-heading text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            NIST AI RMF — Controls Addressed
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {NIST_ALL.map(({ code, name, fn }) => {
              const covered = coveredNist.has(code)
              return (
                <div
                  key={code}
                  className="flex flex-col gap-1.5 rounded-[6px] border p-3"
                  style={{
                    borderColor: covered ? "#8B7CF630" : "#232B27",
                    backgroundColor: covered ? "#8B7CF608" : "#111613",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px]" style={{ color: covered ? "#8B7CF6" : "#6B7570" }}>
                      {code}
                    </span>
                    <span className="font-mono text-[8.5px] text-muted-foreground">{fn}</span>
                  </div>
                  <p className="font-sans text-[11px] leading-tight text-muted-foreground">{name}</p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </DashboardShell>
  )
}
