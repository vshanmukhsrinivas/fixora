import { Link, useNavigate } from 'react-router-dom'
import { Wrench } from 'lucide-react'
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

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

type LoginForm = z.infer<typeof loginSchema>

export function LoginPage() {
  const { login, getDashboardHome } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  const onSubmit = async (data: LoginForm) => {
    try {
      const user = await login(data.email, data.password)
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
            <Wrench className="h-5 w-5" />
          </div>
          <CardTitle className="text-2xl">Sign in to Fixora</CardTitle>
          <CardDescription>
            Access your Fixora workspace to track repairs, approve quotes, and manage bookings.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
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
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <div className="mt-4">
            <GoogleSignInButton mode="signin" />
          </div>

          {import.meta.env.DEV && (
            <div className="mt-4 rounded-lg border border-dashed border-border bg-secondary/50 p-3 text-xs">
              <p className="font-semibold text-foreground">Local Dev Demo Quick-Fill</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 w-full"
                onClick={() => {
                  setValue('email', 'customer@fixora.local')
                  setValue('password', 'FixoraCust@123')
                }}
              >
                Fill Customer Demo Credentials
              </Button>
            </div>
          )}

          <p className="mt-5 text-center text-sm text-muted-foreground">
            New to Fixora?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
