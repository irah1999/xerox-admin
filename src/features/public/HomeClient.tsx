'use client'

import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Autoplay, Navigation, Pagination } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import { MessageCircle, Search, SearchX } from 'lucide-react'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/pagination'
import type { Announcement } from '@/features/announcements/types'
import { useDebounce } from '@/lib/useDebounce'
import { isNew, timeAgo } from '@/lib/utils'
import { fetchFeatured, fetchPage, usePublicConfig, whatsappLink, type PublicConfig } from './publicApi'

function ApplyButton({ a, className = '' }: { a: Announcement; className?: string }) {
  const { data } = usePublicConfig()
  return (
    <a
      href={whatsappLink(data, a)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-sm font-semibold text-white hover:brightness-95 ${className}`}
    >
      <MessageCircle className="size-4" /> Contact Us
    </a>
  )
}

function Hero({ items }: { items: Announcement[] }) {
  return (
    <Swiper
      modules={[Autoplay, Navigation, Pagination]}
      autoplay={{ delay: 5000, pauseOnMouseEnter: true, disableOnInteraction: false }}
      navigation
      pagination={{ clickable: true }}
      loop={items.length > 1}
      className="overflow-hidden rounded-2xl"
    >
      {items.map((a, i) => (
        <SwiperSlide key={a.id}>
          <div className="relative aspect-[16/9] max-h-[460px] w-full bg-accent sm:aspect-[21/9]">
            <img
              src={a.large}
              alt={a.title}
              className="size-full object-cover"
              loading={i === 0 ? 'eager' : 'lazy'}
              fetchPriority={i === 0 ? 'high' : 'auto'}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            {isNew(a.published_at) && (
              <span className="absolute left-4 top-4 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
                NEWLY UPDATED
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-5 pb-9 text-white sm:flex-row sm:items-end sm:justify-between sm:px-10">
              <Link href={`/a/${a.slug}`} className="min-w-0">
                <h2 className="truncate text-xl font-bold sm:text-3xl">{a.title}</h2>
                {a.description && (
                  <p className="mt-1 line-clamp-2 max-w-2xl text-sm text-white/85">{a.description}</p>
                )}
              </Link>
              <ApplyButton a={a} className="shrink-0 self-start sm:self-auto" />
            </div>
          </div>
        </SwiperSlide>
      ))}
    </Swiper>
  )
}

export function AnnouncementCard({ a }: { a: Announcement }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <Link href={`/a/${a.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-accent">
        <img
          src={a.thumb}
          alt={a.title}
          loading="lazy"
          className="size-full object-cover transition group-hover:scale-105"
        />
        {isNew(a.published_at) && (
          <span className="absolute left-2 top-2 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
            NEW
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/a/${a.slug}`}>
          <h3 className="font-semibold leading-snug">{a.title}</h3>
        </Link>
        {a.description && <p className="line-clamp-3 text-sm text-muted">{a.description}</p>}
        <p className="mt-auto pt-1 text-xs text-muted">{timeAgo(a.published_at)}</p>
        <ApplyButton a={a} />
      </div>
    </article>
  )
}

export default function HomeClient({
  initialFeatured,
  initialFeed,
  initialConfig,
}: {
  initialFeatured: Announcement[]
  initialFeed: { items: Announcement[]; next: string | null }
  initialConfig: PublicConfig
}) {
  usePublicConfig(initialConfig)
  const [search, setSearch] = useState('')
  const q = useDebounce(search.trim(), 400)
  const sentinel = useRef<HTMLDivElement>(null)

  const featured = useQuery({
    queryKey: ['featured'],
    queryFn: fetchFeatured,
    initialData: initialFeatured,
    staleTime: 60_000,
  })

  const feed = useInfiniteQuery({
    queryKey: ['feed', q],
    staleTime: 60_000,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchPage(pageParam, q),
    getNextPageParam: (l) => l.next,
    ...(q === '' ? { initialData: { pages: [initialFeed], pageParams: [null] } } : {}),
  })

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(
      (e) => {
        if (e[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage()
        }
      },
      { rootMargin: '400px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const items = feed.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-6">
      {!q && featured.data && featured.data.length > 0 && <Hero items={featured.data} />}
      {!q && featured.isLoading && <div className="skeleton aspect-[21/9] w-full" />}

      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Latest Announcements</h2>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements…"
              aria-label="Search announcements"
              maxLength={60}
              className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((a) => (
            <AnnouncementCard key={a.id} a={a} />
          ))}
          {(feed.isLoading || feed.isFetchingNextPage) &&
            Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-80" />)}
        </div>

        {feed.isError && (
          <p className="text-center text-sm text-danger">
            Could not load announcements.{' '}
            <button className="underline" onClick={() => feed.refetch()}>
              Retry
            </button>
          </p>
        )}
        {!feed.isLoading && !feed.isError && items.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-16 text-muted">
            <SearchX className="size-10" />
            <p>{q ? `No results for "${q}"` : 'No announcements yet'}</p>
          </div>
        )}
        <div ref={sentinel} className="h-4" />
        {!feed.hasNextPage && items.length > 0 && (
          <p className="text-center text-sm text-muted">You&apos;re all caught up ✨</p>
        )}
      </section>
    </main>
  )
}
