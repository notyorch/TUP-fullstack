"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { useAuth } from "@/lib/auth-context"

type Role = "super_admin" | "detection_engineer" | "soc_analyst" | "viewer"

interface User {
  id: number
  email: string
  role: Role
  active: number
  created_at: string
  last_login: string | null
}

interface Invite {
  token: string
  email: string
  role: string
  expires_at: string
}

interface DetectionSettings {
  sentinel_enabled: boolean
  judge_enabled: boolean
  sentinel_connected: boolean
  sentinel_message: string
  judge_connected: boolean
  judge_message: string
  detection_stack: string
}

function Toggle({
  checked,
  disabled,
  onChange,
  label,
  description,
  status,
}: {
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
  label: string
  description: string
  status?: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded border border-[#232B27] bg-[#0A0F0D] px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-sans text-[12px] font-semibold text-white">{label}</span>
        <span className="font-sans text-[11px] leading-relaxed text-[#6B7570]">{description}</span>
        {status ? (
          <span className="font-mono text-[10px] text-[#9AA39D]">{status}</span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full border border-[#232B27] transition-colors disabled:opacity-40"
        style={{ backgroundColor: checked ? "#00F5A0" : "#161C19" }}
      >
        <span
          className="absolute top-0.5 size-5 rounded-full bg-[#0A0F0D] transition-transform"
          style={{ left: checked ? "1.25rem" : "0.125rem" }}
        />
      </button>
    </div>
  )
}

const ROLE_COLORS: Record<string, { bg: string; text: string }> = {
  super_admin:          { bg: "#00F5A0/10", text: "#00F5A0" },
  detection_engineer:   { bg: "#8B7CF6/10", text: "#8B7CF6" },
  soc_analyst:          { bg: "#4D8AFF/10", text: "#4D8AFF" },
  viewer:               { bg: "#232B27",    text: "#9AA39D" },
}

const ROLE_LABELS: Record<string, string> = {
  super_admin:        "Super Admin",
  detection_engineer: "Detection Engineer",
  soc_analyst:        "SOC Analyst",
  viewer:             "Viewer",
}

function RoleBadge({ role }: { role: string }) {
  const c = ROLE_COLORS[role] ?? { bg: "#232B27", text: "#9AA39D" }
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
      style={{ backgroundColor: `color-mix(in srgb, ${c.text} 15%, transparent)`, color: c.text }}
    >
      {ROLE_LABELS[role] ?? role}
    </span>
  )
}

function formatDate(iso: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export default function AdminPage() {
  const { user } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<"detection_engineer" | "soc_analyst" | "viewer">("soc_analyst")
  const [newInviteUrl, setNewInviteUrl] = useState("")
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState("")
  const [loadingInvite, setLoadingInvite] = useState(false)
  const [detection, setDetection] = useState<DetectionSettings | null>(null)
  const [detectionSaving, setDetectionSaving] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const fetchUsers = useCallback(async () => {
    const res = await fetch("/api/admin/users", { credentials: "include" })
    if (res.ok) setUsers(await res.json())
  }, [])

  const fetchInvites = useCallback(async () => {
    const res = await fetch("/api/admin/invites", { credentials: "include" })
    if (res.ok) setInvites(await res.json())
  }, [])

  const fetchDetection = useCallback(async () => {
    const res = await fetch("/api/admin/detection-settings", { credentials: "include" })
    if (res.ok) setDetection(await res.json())
  }, [])

  useEffect(() => {
    fetchUsers()
    fetchInvites()
    fetchDetection()
  }, [fetchUsers, fetchInvites, fetchDetection])

  async function changeRole(userId: number, role: string) {
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ role }),
    })
    if (res.ok) fetchUsers()
  }

  async function deactivateUser(userId: number) {
    if (!confirm("Deactivate this user? They will lose access immediately.")) return
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "DELETE",
      credentials: "include",
    })
    if (res.ok || res.status === 204) fetchUsers()
  }

  async function createInvite(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setNewInviteUrl("")
    setLoadingInvite(true)
    try {
      const res = await fetch("/api/admin/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.detail ?? "Failed to create invite.")
        return
      }
      setNewInviteUrl(data.invite_url)
      setInviteEmail("")
      fetchInvites()
    } catch {
      setError("Could not connect to the server.")
    } finally {
      setLoadingInvite(false)
    }
  }

  async function revokeInvite(token: string) {
    const res = await fetch(`/api/admin/invites/${token}`, {
      method: "DELETE",
      credentials: "include",
    })
    if (res.ok || res.status === 204) fetchInvites()
  }

  async function updateDetection(patch: Partial<Pick<DetectionSettings, "sentinel_enabled" | "judge_enabled">>) {
    if (!detection) return
    setDetectionSaving(true)
    try {
      const res = await fetch("/api/admin/detection-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(patch),
      })
      if (res.ok) setDetection(await res.json())
    } finally {
      setDetectionSaving(false)
    }
  }

  function copyUrl(url: string) {
    navigator.clipboard.writeText(url)
    setCopied(true)
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <DashboardShell title="Admin Panel">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <h2 className="mb-1 font-heading text-lg font-bold text-white">Detection engine</h2>
          <p className="mb-4 text-[12px] text-[#6B7570]">
            Toggle hybrid layers at runtime. API keys in environment are used only when a layer is enabled.
          </p>
          <div className="space-y-2 rounded border border-[#232B27] bg-[#111613] p-4">
            {detection ? (
              <>
                <Toggle
                  checked={detection.sentinel_enabled}
                  disabled={detectionSaving}
                  onChange={(v) => updateDetection({ sentinel_enabled: v })}
                  label="Sentinel v2 (L2)"
                  description="HuggingFace prompt-injection classifier for gray-zone correlation."
                  status={
                    detection.sentinel_enabled
                      ? detection.sentinel_connected
                        ? `Connected — ${detection.sentinel_message}`
                        : `Not connected — ${detection.sentinel_message}`
                      : "Disabled"
                  }
                />
                <Toggle
                  checked={detection.judge_enabled}
                  disabled={detectionSaving}
                  onChange={(v) => updateDetection({ judge_enabled: v })}
                  label="LLM Judge (L3)"
                  description="NVIDIA NIM judge for ambiguous scores after regex + Sentinel."
                  status={
                    detection.judge_enabled
                      ? detection.judge_connected
                        ? `Connected — ${detection.judge_message}`
                        : `Not connected — ${detection.judge_message}`
                      : "Disabled"
                  }
                />
                <p className="pt-1 font-mono text-[10px] text-[#6B7570]">
                  Stack: {detection.detection_stack}
                </p>
              </>
            ) : (
              <p className="py-4 text-center text-[12px] text-[#6B7570]">Loading detection settings…</p>
            )}
          </div>
        </div>

        <div>
          <h2 className="mb-1 font-heading text-lg font-bold text-white">Users</h2>
          <p className="mb-4 text-[12px] text-[#6B7570]">All platform accounts. Deactivated users cannot log in.</p>
          <div className="rounded border border-[#232B27] bg-[#111613] overflow-hidden">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-[#232B27]">
                  {["Email", "Role", "Created", "Last login", "Status", "Actions"].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-[#6B7570]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-[#232B27] last:border-0">
                    <td className="px-4 py-3 text-white">{u.email}</td>
                    <td className="px-4 py-3">
                      {u.role === "super_admin" ? (
                        <RoleBadge role={u.role} />
                      ) : (
                        <select
                          value={u.role}
                          onChange={(e) => changeRole(u.id, e.target.value)}
                          className="rounded border border-[#232B27] bg-[#0A0F0D] px-2 py-1 text-[11px] text-[#9AA39D] outline-none focus:border-[#00F5A0]"
                        >
                          <option value="detection_engineer">Detection Engineer</option>
                          <option value="soc_analyst">SOC Analyst</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#6B7570]">{formatDate(u.created_at)}</td>
                    <td className="px-4 py-3 text-[#6B7570]">{formatDate(u.last_login)}</td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center rounded px-2 py-0.5 text-[10px] font-bold uppercase"
                        style={{
                          backgroundColor: u.active ? "rgba(0,245,160,0.1)" : "rgba(255,77,109,0.1)",
                          color: u.active ? "#00F5A0" : "#FF4D6D",
                        }}
                      >
                        {u.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.role !== "super_admin" && u.id !== user?.id && u.active ? (
                        <button
                          type="button"
                          onClick={() => deactivateUser(u.id)}
                          className="text-[11px] text-[#FF4D6D] transition-opacity hover:opacity-75"
                        >
                          Deactivate
                        </button>
                      ) : (
                        <span className="text-[#232B27]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[#6B7570]">No users yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="mb-1 font-heading text-lg font-bold text-white">Invite user</h2>
          <p className="mb-4 text-[12px] text-[#6B7570]">
            Generate an invite link. If SMTP is not configured, copy and share the link directly.
          </p>
          <form onSubmit={createInvite} className="rounded border border-[#232B27] bg-[#111613] p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#9AA39D]">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@example.com"
                  className="w-full rounded border border-[#232B27] bg-[#0A0F0D] px-3 py-2 text-sm text-white placeholder-[#6B7570] outline-none focus:border-[#00F5A0]"
                />
              </div>
              <div className="w-full sm:w-52">
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#9AA39D]">
                  Role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
                  className="w-full rounded border border-[#232B27] bg-[#0A0F0D] px-3 py-2 text-sm text-white outline-none focus:border-[#00F5A0]"
                >
                  <option value="detection_engineer">Detection Engineer</option>
                  <option value="soc_analyst">SOC Analyst</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={loadingInvite}
                className="shrink-0 rounded bg-[#00F5A0] px-4 py-2 text-sm font-bold text-[#0A0F0D] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {loadingInvite ? "Creating..." : "Create invitation"}
              </button>
            </div>
            {error && <p className="mt-3 text-[12px] text-[#FF4D6D]">{error}</p>}

            {newInviteUrl && (
              <div className="mt-4 rounded border border-[#00F5A0]/30 bg-[#00F5A0]/5 p-3">
                <p className="mb-1.5 text-[11px] font-medium text-[#00F5A0]">Invite link created (valid 48h)</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 break-all font-mono text-[11px] text-[#9AA39D]">{newInviteUrl}</code>
                  <button
                    type="button"
                    onClick={() => copyUrl(newInviteUrl)}
                    className="shrink-0 rounded border border-[#232B27] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:border-[#00F5A0] hover:text-[#00F5A0]"
                  >
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        {invites.length > 0 && (
          <div>
            <h2 className="mb-1 font-heading text-base font-bold text-white">Active invites</h2>
            <p className="mb-3 text-[12px] text-[#6B7570]">Pending invites that have not been used yet.</p>
            <div className="rounded border border-[#232B27] bg-[#111613] overflow-hidden">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="border-b border-[#232B27]">
                    {["Email", "Role", "Expires", ""].map((h, i) => (
                      <th key={i} className="px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-[#6B7570]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {invites.map((inv) => (
                    <tr key={inv.token} className="border-b border-[#232B27] last:border-0">
                      <td className="px-4 py-3 text-white">{inv.email}</td>
                      <td className="px-4 py-3"><RoleBadge role={inv.role} /></td>
                      <td className="px-4 py-3 text-[#6B7570]">{formatDate(inv.expires_at)}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => revokeInvite(inv.token)}
                          className="text-[11px] text-[#FF4D6D] transition-opacity hover:opacity-75"
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  )
}
