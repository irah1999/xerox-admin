import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom'
import { AuthProvider } from '@/features/auth/AuthContext'
import AdminLayout from './AdminLayout'
import PublicShell from '@/features/public/PublicShell'

const Home = lazy(() => import('@/features/public/HomePage'))
const AnnouncementPage = lazy(() => import('@/features/public/AnnouncementPage'))
const Login = lazy(() => import('@/features/auth/LoginPage'))
const Tickets = lazy(() => import('@/features/tickets/TicketsPage'))
const Announcements = lazy(() => import('@/features/announcements/AnnouncementsPage'))
const Reports = lazy(() => import('@/features/reports/ReportsPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))

const Fallback = <div className="grid min-h-[40vh] place-items-center text-muted">Loading…</div>
const S = (el: React.ReactNode) => <Suspense fallback={Fallback}>{el}</Suspense>

const router = createBrowserRouter([
  { element: <PublicShell />, children: [
    { path: '/', element: S(<Home />) },
    { path: '/a/:slug', element: S(<AnnouncementPage />) },
  ] },
  { element: <AuthProvider><Outlet /></AuthProvider>, children: [
  { path: '/admin/login', element: S(<Login />) },
  { path: '/admin', element: <AdminLayout />, children: [
    { index: true, element: <Navigate to="tickets" replace /> },
    { path: 'tickets', element: S(<Tickets />) },
    { path: 'announcements', element: S(<Announcements />) },
    { path: 'reports', element: S(<Reports />) },
    { path: 'settings', element: S(<SettingsPage />) },
  ] },
  ] },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
