'use client'

import Link from 'next/link'
import { ArrowLeft, MessageCircle } from 'lucide-react'
import type { Announcement } from '@/features/announcements/types'
import { fmtDateTime } from '@/lib/utils'
import { usePublicConfig, whatsappLink, type PublicConfig } from './publicApi'

export default function AnnouncementClient({
  item,
  initialConfig,
}: {
  item: Announcement
  initialConfig: PublicConfig
}) {
  const { data: cfg } = usePublicConfig(initialConfig)

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> All announcements
      </Link>
      <article className="overflow-hidden rounded-2xl border border-border bg-card">
        <img
          src={item.large}
          alt={item.title}
          className="max-h-[520px] w-full bg-accent object-contain"
        />
        <div className="space-y-3 p-5">
          <h1 className="text-2xl font-bold">{item.title}</h1>
          <p className="text-xs text-muted">{fmtDateTime(item.published_at)}</p>
          {item.description && <p className="whitespace-pre-line text-muted">{item.description}</p>}
          <a
            href={whatsappLink(cfg, item)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-5 py-2.5 font-semibold text-white hover:brightness-95"
          >
            <MessageCircle className="size-4" /> Contact Us
          </a>
        </div>
      </article>
    </main>
  )
}
