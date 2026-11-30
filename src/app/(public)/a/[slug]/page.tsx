import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import AnnouncementClient from '@/features/public/AnnouncementClient'
import { getServerAnnouncementBySlug, getServerPublicConfig } from '@/lib/public-data'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const item = await getServerAnnouncementBySlug(slug)
  if (!item) return { title: 'Announcement not found' }

  const desc = item.description || 'Latest TN Govt exam & job announcements'
  return {
    title: `${item.title} | Announcement`,
    description: desc,
    openGraph: {
      type: 'article',
      title: item.title,
      description: desc,
      images: item.large ? [{ url: item.large }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: item.title,
      description: desc,
      images: item.large ? [item.large] : undefined,
    },
  }
}

export default async function AnnouncementDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const [item, config] = await Promise.all([
    getServerAnnouncementBySlug(slug),
    getServerPublicConfig(),
  ])

  if (!item) notFound()
  return <AnnouncementClient item={item} initialConfig={config} />
}
