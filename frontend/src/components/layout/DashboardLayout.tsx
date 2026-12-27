import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bell,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  Shield,
  User as UserIcon,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import { notificationsApi } from '@/api/endpoints'
import { FixoraChatbotWidget } from '@/components/shared/FixoraChatbotWidget'
import { ThemeSwitcher } from '@/components/shared/ThemeSwitcher'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  end?: boolean
}

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const { data: notifData } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => notificationsApi.list({ is_read: 'false' }),
    refetchInterval: 30_000,
    enabled: Boolean(user),
  })

  const unreadCount = notifData?.unread_count ?? 0

  const customerNav: NavItem[] = [
    { to: '/customer', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/customer/book', label: 'Book a Repair', icon: PlusCircle },
    { to: '/customer/repairs', label: 'My Repairs', icon: ClipboardList },
    { to: '/customer/payments', label: 'Payments & Invoices', icon: CreditCard },
    { to: '/customer/support', label: 'Support Tickets', icon: LifeBuoy },
    { to: '/customer/notifications', label: 'Notifications', icon: Bell },
    { to: '/customer/profile', label: 'Profile & Addresses', icon: UserIcon },
  ]

  const technicianNav: NavItem[] = [
    { to: '/technician', label: 'Job Overview', icon: LayoutDashboard, end: true },
    { to: '/technician/jobs', label: 'Assigned Jobs', icon: Wrench },
    { to: '/technician/notifications', label: 'Notifications', icon: Bell },
  ]

  const supervisorNav: NavItem[] = [
    { to: '/supervisor', label: 'Supervisor Monitor', icon: Shield, end: true },
    { to: '/supervisor/notifications', label: 'Notifications', icon: Bell },
  ]

  const adminNav: NavItem[] = [
    { to: '/admin', label: 'Analytics', icon: LayoutDashboard, end: true },
    { to: '/admin/repairs', label: 'Repair Requests', icon: ClipboardList },
    { to: '/admin/technicians', label: 'Technicians', icon: Users },
    { to: '/admin/catalog', label: 'Device Catalogue', icon: Settings },
    { to: '/admin/payments', label: 'Payments & Refunds', icon: CreditCard },
    { to: '/admin/support', label: 'Support & Feedback', icon: LifeBuoy },
  ]

  const navItems =
    user?.role === 'ADMIN'
      ? adminNav
      : user?.role === 'SUPERVISOR'
        ? supervisorNav
        : user?.role === 'TECHNICIAN'
          ? technicianNav
          : customerNav

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b px-5">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Wrench className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-bold text-slate-900">Fixora</span>
          </Link>
          <button
            type="button"
            className="rounded p-1 text-slate-500 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b px-5 py-3">
          <p className="truncate text-sm font-semibold text-slate-900">{user?.full_name}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
          <span className="mt-1.5 inline-block rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
            {user?.role}
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.label === 'Notifications' && unreadCount > 0 && (
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden text-sm text-slate-500 lg:block">
            Approval-first electronics repair workspace
          </div>

          <div className="flex items-center gap-3">
            <ThemeSwitcher />
            {user?.role !== 'ADMIN' && (
              <Link
                to={
                  user?.role === 'TECHNICIAN'
                    ? '/technician/notifications'
                    : user?.role === 'SUPERVISOR'
                      ? '/supervisor/notifications'
                      : '/customer/notifications'
                }
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}
            <Link to="/" className="text-xs font-medium text-slate-600 hover:text-slate-900">
              Public Site
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
        <FixoraChatbotWidget />
      </div>
    </div>
  )
}
