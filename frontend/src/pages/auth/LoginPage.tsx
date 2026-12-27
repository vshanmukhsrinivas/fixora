import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Shield, ShieldCheck, User as UserIcon, Wrench } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { extractApiErrorMessage } from '@/api/client'
import { GoogleSignInButton } from '@/components/shared/GoogleSignInButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, PasswordInput } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { cn } from '@/lib/utils'
import type { UserRole } from '@/types/api'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

type LoginForm = z.infer<typeof loginSchema>

const PORTALS: Array<{
  role: UserRole
  label: string
  shortLabel: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  placeholderEmail: string
}> = [
  {
    role: 'CUSTOMER',
    label: 'Customer Portal',
    shortLabel: 'Customer',
    description: 'Book repairs, review diagnosis & quotations, and track your device live.',
    icon: UserIcon,
    placeholderEmail: 'customer@fixora.local',
  },
  {
    role: 'TECHNICIAN',
    label: 'Repair Technician Portal',
    shortLabel: 'Technician',
    description: 'Access assigned jobs, record inspections, submit quotations & update repair progress.',
    icon: Wrench,
    placeholderEmail: 'tech@fixora.local',
  },
  {
    role: 'SUPERVISOR',
    label: 'Repair Supervisor Portal',
    shortLabel: 'Supervisor',
    description: 'Monitor live repairs, handle customer & technician escalations, and track SLAs.',
    icon: Shield,
    placeholderEmail: 'supervisor@fixora.local',
  },
  {
    role: 'ADMIN',
    label: 'Administrator Portal',
    shortLabel: 'Admin',
    description: 'Oversee bookings, assign technicians, manage catalogue, payments & analytics.',
    icon: ShieldCheck,
    placeholderEmail: 'admin@fixora.local',
  },
]

export function LoginPage({
  defaultRole,
  lockRole = false,
}: {
  defaultRole?: UserRole
  lockRole?: boolean
}) {
  const [searchParams] = useSearchParams()
  const queryRole = searchParams.get('role')?.toUpperCase()
  const initialRole: UserRole =
    defaultRole ??
    (queryRole === 'ADMIN' ||
    queryRole === 'SUPERVISOR' ||
    queryRole === 'TECHNICIAN' ||
    queryRole === 'CUSTOMER'
      ? queryRole
      : 'CUSTOMER')

  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole)
  const { login, logout, getDashboardHome } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    if (defaultRole) setSelectedRole(defaultRole)
  }, [defaultRole])

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  const activePortal = PORTALS.find((p) => p.role === selectedRole) ?? PORTALS[0]
  const ActiveIcon = activePortal.icon

  const onSubmit = async (data: LoginForm) => {
    try {
      const user = await login(data.email, data.password)
      if (user.role !== selectedRole) {
        await logout()
        toast({
          title: 'Wrong portal for this account',
          description: `This account has role ${user.role}. Switch to the ${user.role.toLowerCase()} login tab.`,
          variant: 'error',
        })
        return
      }
      toast({ title: `Welcome back, ${user.full_name}`, variant: 'success' })
      navigate(getDashboardHome(user.role), { replace: true })
    } catch (err) {
      toast({ title: 'Sign in failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            <ActiveIcon className="h-5 w-5" />
          </div>
          <CardTitle className="text-2xl">{activePortal.label}</CardTitle>
          <CardDescription>{activePortal.description}</CardDescription>

          {!lockRole && (
            <div
              role="tablist"
              aria-label="Select login portal"
              className="mt-4 grid grid-cols-4 gap-1 rounded-xl border border-border bg-secondary/70 p-1"
            >
              {PORTALS.map((portal) => {
                const Icon = portal.icon
                const active = selectedRole === portal.role
                return (
                  <button
                    key={portal.role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedRole(portal.role)}
                    className={cn(
                      'inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-all',
                      active
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{portal.shortLabel}</span>
                  </button>
                )
              })}
            </div>
          )}
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder={activePortal.placeholderEmail}
                className="mt-1.5"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link to="/forgot-password" className="text-xs text-blue-600 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="mt-1.5">
                <PasswordInput id="password" {...register('password')} />
              </div>
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : `Sign In as ${activePortal.shortLabel}`}
            </Button>
          </form>

          {selectedRole === 'CUSTOMER' && (
            <div className="mt-4">
              <GoogleSignInButton mode="signin" />
            </div>
          )}

          {import.meta.env.DEV && (
            <div className="mt-4 rounded-lg border border-dashed border-border bg-secondary/50 p-3 text-xs">
              <p className="font-semibold text-foreground">Local Dev Demo Quick-Fill ({activePortal.shortLabel})</p>
              <p className="mt-0.5 text-muted-foreground">
                Requires <code>seed_fixora --with-demo-users</code>
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 w-full"
                onClick={() => {
                  const creds: Record<UserRole, { email: string; password: string }> = {
                    CUSTOMER: { email: 'customer@fixora.local', password: 'FixoraCust@123' },
                    TECHNICIAN: { email: 'tech@fixora.local', password: 'FixoraTech@123' },
                    SUPERVISOR: { email: 'supervisor@fixora.local', password: 'FixoraSup@123' },
                    ADMIN: { email: 'admin@fixora.local', password: 'FixoraAdmin@123' },
                  }
                  setValue('email', creds[selectedRole].email)
                  setValue('password', creds[selectedRole].password)
                }}
              >
                Fill {activePortal.shortLabel} Demo Credentials
              </Button>
            </div>
          )}

          {selectedRole === 'CUSTOMER' ? (
            <p className="mt-5 text-center text-sm text-slate-600">
              New to Fixora?{' '}
              <Link to="/register" className="font-semibold text-blue-600 hover:underline">
                Create an account
              </Link>
            </p>
          ) : (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
              <Link to="/login" className="hover:underline">Customer Login</Link>
              <span>·</span>
              <Link to="/technician/login" className="hover:underline">Technician Login</Link>
              <span>·</span>
              <Link to="/supervisor/login" className="hover:underline">Supervisor Login</Link>
              <span>·</span>
              <Link to="/admin/login" className="hover:underline">Admin Login</Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
