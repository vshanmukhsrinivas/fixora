import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Menu, Wrench, X } from 'lucide-react'
import { FixoraChatbotWidget } from '@/components/shared/FixoraChatbotWidget'
import { ThemeSwitcher } from '@/components/shared/ThemeSwitcher'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'

export function PublicLayout() {
  const { isAuthenticated, user, getDashboardHome } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  const navItems = [
    { to: '/', label: 'Home' },
    { to: '/services', label: 'Services' },
    { to: '/about', label: 'About' },
    { to: '/contact', label: 'Contact' },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Wrench className="h-5 w-5" />
            </span>
            <div>
              <span className="font-display text-xl font-bold text-slate-900">Fixora</span>
              <span className="hidden text-xs text-slate-500 sm:block">Certified Electronics Care</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `text-sm font-medium transition-colors ${
                    isActive ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <ThemeSwitcher />
            {isAuthenticated && user ? (
              <Link to={getDashboardHome(user.role)}>
                <Button>Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline">Sign In</Button>
                </Link>
                <Link to="/customer/book">
                  <Button>Book a Repair</Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMenuOpen(false)}
                  className="text-sm font-medium text-slate-700"
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t pt-3">
                <div className="flex items-center justify-between pb-2">
                  <span className="text-xs font-medium text-muted-foreground">Appearance</span>
                  <ThemeSwitcher />
                </div>
                {isAuthenticated && user ? (
                  <Link to={getDashboardHome(user.role)} onClick={() => setMenuOpen(false)}>
                    <Button className="w-full">Dashboard</Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMenuOpen(false)}>
                      <Button variant="outline" className="w-full">
                        Sign In
                      </Button>
                    </Link>
                    <Link to="/customer/book" onClick={() => setMenuOpen(false)}>
                      <Button className="w-full">Book a Repair</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <FixoraChatbotWidget />

      <footer className="fixora-footer">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
          <div>
            <div className="flex items-center gap-2 text-foreground">
              <Wrench className="h-5 w-5 text-primary" />
              <span className="font-display text-lg font-bold">Fixora</span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Transparent, approval-first electronics repair with certified technicians, itemized
              quotations, and live repair milestones.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/services" className="hover:text-primary">Repair Services</Link></li>
              <li><Link to="/customer/book" className="hover:text-primary">Book a Repair</Link></li>
              <li><Link to="/about" className="hover:text-primary">How It Works</Link></li>
              <li><Link to="/contact" className="hover:text-primary">Contact Support</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">Portals &amp; Logins</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/login" className="hover:text-primary">Customer Sign In</Link></li>
              <li><Link to="/technician/login" className="hover:text-primary">Repair Technician Portal</Link></li>
              <li><Link to="/supervisor/login" className="hover:text-primary">Supervisor Portal</Link></li>
              <li><Link to="/admin/login" className="hover:text-primary">Administrator Portal</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">Support</h4>
            <p className="mt-3 text-sm text-muted-foreground">support@fixora.example.com</p>
            <p className="mt-1 text-sm text-muted-foreground">+91 80 4567 8900</p>
            <p className="mt-1 text-xs text-muted-foreground">Mon–Sat, 9:00 AM – 8:30 PM IST</p>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Fixora Electronics Care. All rights reserved.
        </div>
      </footer>
    </div>
  )
}
