import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { extractApiErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (res: { credential?: string }) => void }) => void
          renderButton: (el: HTMLElement, options: Record<string, unknown>) => void
        }
      }
    }
  }
}

export function GoogleSignInButton({ mode = 'signin' }: { mode?: 'signin' | 'signup' }) {
  const { googleLogin, getDashboardHome } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const gsiBtnRef = useRef<HTMLDivElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [devModalOpen, setDevModalOpen] = useState(false)
  const [email, setEmail] = useState('priya.google@gmail.com')
  const [fullName, setFullName] = useState('Priya Google User')

  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || ''

  useEffect(() => {
    if (!clientId || !gsiBtnRef.current) return

    const initGsi = () => {
      if (!window.google?.accounts?.id || !gsiBtnRef.current) return
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response.credential) return
          setBusy(true)
          try {
            const user = await googleLogin({ id_token: response.credential })
            toast({ title: `Signed in as ${user.full_name}`, variant: 'success' })
            navigate(getDashboardHome(user.role), { replace: true })
          } catch (err) {
            toast({
              title: 'Google Sign-In failed',
              description: extractApiErrorMessage(err),
              variant: 'error',
            })
          } finally {
            setBusy(false)
          }
        },
      })
      window.google.accounts.id.renderButton(gsiBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: Math.min(360, gsiBtnRef.current.offsetWidth || 340),
        text: mode === 'signup' ? 'signup_with' : 'signin_with',
      })
    }

    if (window.google?.accounts?.id) {
      initGsi()
      return
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = initGsi
    document.head.appendChild(script)
  }, [clientId, getDashboardHome, googleLogin, mode, navigate, toast])

  const handleSandboxGoogleLogin = async (targetEmail: string, targetName: string) => {
    setBusy(true)
    try {
      const user = await googleLogin({
        email: targetEmail.trim(),
        full_name: targetName.trim(),
      })
      setDevModalOpen(false)
      toast({ title: `Welcome, ${user.full_name}`, variant: 'success' })
      navigate(getDashboardHome(user.role), { replace: true })
    } catch (err) {
      toast({
        title: 'Google Sign-In failed',
        description: extractApiErrorMessage(err),
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-border" />
        <span className="mx-3 shrink-0 text-xs uppercase tracking-wide text-muted-foreground">
          Or
        </span>
        <div className="flex-grow border-t border-border" />
      </div>

      {clientId ? (
        <div ref={gsiBtnRef} className="flex min-h-[42px] justify-center" />
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (import.meta.env.DEV) {
              setDevModalOpen((v) => !v)
            } else {
              toast({
                title: 'Google Sign-In requires setup',
                description:
                  'Add VITE_GOOGLE_CLIENT_ID in Vercel and GOOGLE_CLIENT_ID on Render from Google Cloud Console.',
                variant: 'default',
              })
            }
          }}
          className="w-full gap-2.5 bg-card"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {mode === 'signup' ? 'Continue with Google' : 'Sign in with Google'}
        </Button>
      )}

      {devModalOpen && !clientId && (
        <div className="rounded-xl border border-border bg-secondary/40 p-3.5 text-left text-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-foreground">Choose Google Account (Local Sandbox)</p>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setDevModalOpen(false)}
            >
              Close
            </button>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full justify-start"
            disabled={busy}
            onClick={() => handleSandboxGoogleLogin('customer@fixora.local', 'Priya Nair')}
          >
            Priya Nair (customer@fixora.local)
          </Button>
          <div className="space-y-2 border-t border-border pt-2">
            <div>
              <Label className="text-[11px]">Google Email</Label>
              <Input
                className="mt-1 h-8 text-xs"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-[11px]">Full Name</Label>
              <Input
                className="mt-1 h-8 text-xs"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full"
              disabled={busy || !email.trim()}
              onClick={() => handleSandboxGoogleLogin(email, fullName)}
            >
              {busy ? 'Signing in...' : 'Continue with This Google Account'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
