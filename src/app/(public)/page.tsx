import HomeClient from '@/features/public/HomeClient'
import { getServerPublicConfig, getServerPublicFeed } from '@/lib/public-data'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [config, featured, feed] = await Promise.all([
    getServerPublicConfig(),
    getServerPublicFeed(5),
    getServerPublicFeed(10),
  ])

  const last = feed.length === 10 ? feed[feed.length - 1] : null
  const next =
    feed.length === 10 && last
      ? Buffer.from(`${last.published_at}|${last.id}`, 'utf8').toString('base64url')
      : null

  return (
    <HomeClient
      initialFeatured={featured.slice(0, 5)}
      initialFeed={{ items: feed, next }}
      initialConfig={config}
    />
  )
}
