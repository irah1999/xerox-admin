import type { Metadata } from 'next'
import { Inter, Noto_Sans_Tamil } from 'next/font/google'
import Providers from '@/components/Providers'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const tamil = Noto_Sans_Tamil({
  subsets: ['tamil'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-tamil',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Latest TN Govt Exam & Job Announcements',
  description: 'Latest Tamil Nadu Government exam and job announcements. Apply easily through WhatsApp.',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    type: 'website',
    title: 'Latest TN Govt Exam & Job Announcements',
    description: 'Browse the latest exam and job announcements and apply through WhatsApp.',
  },
}

const themeBootScript = `try{var t=localStorage.getItem('theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${tamil.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <div className="app-shell">
          <Providers>{children}</Providers>
        </div>
      </body>
    </html>
  )
}
