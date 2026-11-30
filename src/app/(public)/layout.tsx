import PublicShellClient from '@/features/public/PublicShellClient'
import { getServerPublicConfig } from '@/lib/public-data'

export const dynamic = 'force-dynamic'

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const config = await getServerPublicConfig()
  return <PublicShellClient initialConfig={config}>{children}</PublicShellClient>
}
