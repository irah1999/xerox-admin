import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { pub, type Envelope } from '@/lib/api'
import type { Announcement } from '@/features/announcements/types'
import { fmtDateTime } from '@/lib/utils'
import { useSeo, usePublicConfig, whatsappLink } from './publicApi'
import { MessageCircle } from 'lucide-react'

export default function AnnouncementPage() {
  const { slug = '' } = useParams()
  const cfg = usePublicConfig()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['ann', slug], retry: false,
    queryFn: async () => (await pub.get<Envelope<Announcement>>(`/announcements/${encodeURIComponent(slug)}`)).data.data,
  })
  useSeo(data ? `${data.title} | Announcement` : 'Announcement', data?.description ?? undefined, data?.large)

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="size-4" /> All announcements</Link>
      {isLoading && <div className="skeleton h-96" />}
      {isError && <p className="py-20 text-center text-muted">This announcement was not found.</p>}
      {data && (
        <article className="overflow-hidden rounded-2xl border border-border bg-card">
          <img src={data.large} alt={data.title} className="max-h-[520px] w-full bg-accent object-contain" />
          <div className="space-y-3 p-5">
            <h1 className="text-2xl font-bold">{data.title}</h1>
            <p className="text-xs text-muted">{fmtDateTime(data.published_at)}</p>
            {data.description && <p className="whitespace-pre-line text-muted">{data.description}</p>}
            <a href={whatsappLink(cfg.data, data)} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-5 py-2.5 font-semibold text-white hover:brightness-95">
              <MessageCircle className="size-4" /> Apply on WhatsApp
            </a>
          </div>
        </article>
      )}
    </main>
  )
}
