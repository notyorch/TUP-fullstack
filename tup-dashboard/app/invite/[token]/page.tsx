"use client"

import { use, useState } from "react"
import { useRouter } from "next/navigation"
import { setAccessToken } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const MIN_PW = 16

function PasswordStrengthBar({ password }: { password: string }) {
  const len = password.length
  const pct = Math.min((len / MIN_PW) * 100, 100)
  const color = len === 0 ? "#232B27" : len < 8 ? "#FF4D6D" : len < MIN_PW ? "#FFB020" : "#00F5A0"
  return (
    <div className="mt-1.5 space-y-1">
      <div className="h-1 w-full rounded-full bg-[#232B27]">
        <div className="h-1 rounded-full transition-all duration-200" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <p className="text-right text-[11px]" style={{ color: len >= MIN_PW ? "#00F5A0" : "#6B7570" }}>
        {len} / {MIN_PW} characters minimum
      </p>
    </div>
  )
}

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (password.length < MIN_PW) {
      setError(`Password must be at least ${MIN_PW} characters.`)
      return
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }
    setLoading(true)
    try {
      const res = await fetch("/api/auth/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_token: token, password }),
        credentials: "include",
      })
      const data = await res.json()
      if (!res.ok) { setError(data.detail ?? "Failed to create account."); return }
      if (data.access_token) { setAccessToken(data.access_token); router.push("/") }
    } catch {
      setError("Could not connect to the server.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0A0F0D] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <svg width="48" height="48" viewBox="125 128 750 752" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M347.145 128.418C327.558 130.34 315.114 132.493 300.52 136.644C247.597 151.79 200.896 185.464 168.865 231.67C147.819 261.962 134.684 297.328 130.075 335.461C129.154 343.688 129 367.29 129 498.99C129 596.553 129.307 655.906 129.845 661.211C133.839 704.649 151.736 747.857 180.464 783.838C188.606 793.986 206.272 811.592 216.488 819.742C254.433 849.879 299.906 867.87 347.529 871.329C355.517 871.945 404.907 872.098 508.449 871.945C656.695 871.637 657.924 871.637 667.833 870.022C732.124 859.49 783.741 828.891 823.914 777.533C829.06 770.845 838.354 756.544 843.347 747.549C854.254 727.944 862.55 704.803 866.775 682.738C871.153 659.673 870.999 665.516 870.999 501.142C870.999 403.041 870.692 346.532 870.231 340.843C865.315 286.718 841.273 236.206 801.715 196.997C761.773 157.325 710.924 133.492 655.927 128.648C647.862 127.956 354.288 127.726 347.145 128.418ZM533.566 243.126C563.216 247.201 587.334 254.581 613.297 267.574C649.168 285.565 679.892 310.859 705.01 343.149C741.418 389.894 759.776 446.94 757.856 507.293C756.857 536.892 752.786 559.419 743.415 586.481C736.426 606.701 728.821 622.155 716.224 641.529C685.192 689.196 638.107 725.869 583.724 744.782C560.604 752.854 537.945 757.083 508.295 758.774L499.232 759.235V661.672L510.216 660.826C551.003 657.443 585.875 641.221 613.834 612.544C622.207 603.934 625.971 599.167 635.034 585.712C639.643 578.793 648.016 561.033 651.242 551.192C656.926 533.663 659.153 519.209 659.153 499.605C659.153 464.469 648.707 432.717 627.66 404.348C620.594 394.891 604.924 379.053 595.861 372.288C571.895 354.528 544.934 343.841 516.514 340.766C506.145 339.69 484.1 340.305 473.884 341.996C438.474 347.839 405.982 365.368 381.326 391.816C377.332 396.121 373.03 401.119 371.724 402.887L369.42 406.039L378.023 401.58C389.084 395.891 399.223 392.123 409.362 389.971C420.346 387.587 443.236 387.434 453.145 389.586C482.487 395.967 505.837 410.652 524.119 434.255C532.568 445.095 536.792 453.091 541.401 466.545C548.084 486.381 549.159 506.831 544.55 527.666C538.713 554.652 522.736 579.793 501.305 595.784C483.869 608.777 470.12 614.082 443.543 617.926C436.4 619.002 428.335 620.463 425.723 621.309C411.206 625.845 396.842 638.684 389.775 653.369C383.246 666.823 382.478 673.281 382.478 715.951V747.78L371.187 747.319C357.361 746.704 347.759 744.551 337.62 739.554C319.416 730.712 304.668 713.875 298.062 694.578C295.066 685.813 294.068 678.97 293.377 662.825C291.61 622.77 285.465 605.241 259.349 566.108C250.669 553.114 246.445 544.657 244.601 536.508C241.375 522.285 241.145 484.305 244.141 462.317C253.665 391.047 294.759 326.159 356.362 285.104C371.724 274.878 382.478 268.958 397.533 262.423C424.11 250.968 448.306 244.894 479.645 241.665C491.013 240.512 520.278 241.358 533.566 243.126Z" fill="#00F5A0"/>
          </svg>
          <div className="text-center">
            <span className="font-display text-3xl font-extrabold tracking-tight text-white">
              TUP<span className="text-[#00F5A0]">.</span>
            </span>
            <p className="mt-1 text-sm text-[#6B7570]">You have been invited to the platform</p>
          </div>
        </div>

        <div className="rounded-xl border border-[#232B27] bg-[#111613] p-7">
          <h2 className="mb-1 font-heading text-base font-bold text-white">Complete your account</h2>
          <p className="mb-6 text-[12px] text-[#6B7570]">Set a strong password to activate your account.</p>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9AA39D]">Password</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`Minimum ${MIN_PW} characters`}
                autoFocus
                className="border-[#232B27] bg-[#0A0F0D] text-white placeholder:text-[#6B7570] focus-visible:border-[#00F5A0] focus-visible:ring-[#00F5A0]/20"
              />
              <PasswordStrengthBar password={password} />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#9AA39D]">Confirm password</label>
              <Input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="border-[#232B27] bg-[#0A0F0D] text-white placeholder:text-[#6B7570] focus-visible:border-[#00F5A0] focus-visible:ring-[#00F5A0]/20"
              />
            </div>
            {error && <p className="text-[12px] text-[#FF4D6D]">{error}</p>}
            <Button
              type="submit"
              disabled={loading}
              className="h-10 w-full bg-[#00F5A0] text-[#0A0F0D] hover:bg-[#00F5A0]/90 font-bold"
            >
              {loading ? "Creating account..." : "Create account"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
