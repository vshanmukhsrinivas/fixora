import { Link, useNavigate } from 'react-router-dom'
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

import { isValidPhone, sanitizePhoneInput } from '@/lib/validation'

const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Enter your full name'),
    email: z.string().email('Enter a valid email address'),
    phone: z
      .string()
      .refine((v) => isValidPhone(v), {
        message: 'Enter a valid 10-digit mobile number',
      }),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm_password: z.string(),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })

type RegisterForm = z.infer<typeof registerSchema>

export function RegisterPage() {
  const { register: registerCustomer } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) })

  const onSubmit = async (data: RegisterForm) => {
    try {
      await registerCustomer({
        email: data.email,
        full_name: data.full_name,
        phone: data.phone,
        password: data.password,
      })
      toast({ title: 'Account created!', description: 'Welcome to Fixora.', variant: 'success' })
      navigate('/customer', { replace: true })
    } catch (err) {
      toast({ title: 'Registration failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Create your Fixora account</CardTitle>
          <CardDescription>Book electronics repairs and track progress transparently</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="full_name">Full Name</Label>
              <Input id="full_name" className="mt-1.5" {...register('full_name')} />
              {errors.full_name && <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>}
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" className="mt-1.5" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <Label htmlFor="phone">Mobile Number (10 digits) *</Label>
              <Input
                id="phone"
                type="tel"
                className="mt-1.5"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                {...register('phone', {
                  onChange: (e) => {
                    e.target.value = sanitizePhoneInput(e.target.value)
                  },
                })}
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="mt-1.5">
                <PasswordInput id="password" {...register('password')} />
              </div>
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>
            <div>
              <Label htmlFor="confirm_password">Confirm Password</Label>
              <div className="mt-1.5">
                <PasswordInput id="confirm_password" {...register('confirm_password')} />
              </div>
              {errors.confirm_password && (
                <p className="mt-1 text-xs text-red-600">{errors.confirm_password.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>
          <div className="mt-4">
            <GoogleSignInButton mode="signup" />
          </div>
          <p className="mt-5 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-blue-600 hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
