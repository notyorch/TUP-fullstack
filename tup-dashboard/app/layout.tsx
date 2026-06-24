import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { BootProvider } from '@/components/dashboard/boot-provider'
import { SettingsProvider } from '@/lib/settings-store'
import { AuthProvider } from '@/lib/auth-context'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  Space_Grotesk,
  Plus_Jakarta_Sans,
  Syne,
  B612_Mono,
} from 'next/font/google'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
})
const plusJakarta = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  subsets: ['latin'],
})
const syne = Syne({
  variable: '--font-syne',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
})
const b612Mono = B612_Mono({
  variable: '--font-b612-mono',
  subsets: ['latin'],
  weight: ['400', '700'],
})

export const metadata: Metadata = {
  title: 'TUP — AI Governance & Security Platform',
  description:
    'Monitor, detect, and respond to AI security threats across your LLM infrastructure in real time.',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-dark-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: 'TUP — AI Governance & Security Platform',
    description:
      'Monitor, detect, and respond to AI security threats across your LLM infrastructure in real time.',
    siteName: 'TUP',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'TUP — AI Governance & Security Platform',
    description:
      'Monitor, detect, and respond to AI security threats across your LLM infrastructure in real time.',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0a0a0a',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`dark ${spaceGrotesk.variable} ${plusJakarta.variable} ${syne.variable} ${b612Mono.variable} bg-background`}
    >
      <body className="font-sans antialiased">
        <TooltipProvider>
          <AuthProvider>
            <BootProvider>
              <SettingsProvider>
                {children}
              </SettingsProvider>
            </BootProvider>
          </AuthProvider>
        </TooltipProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
