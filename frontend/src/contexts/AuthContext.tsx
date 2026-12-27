import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authApi } from '@/api/endpoints'
import { TOKEN_STORAGE } from '@/api/client'
import type { User, UserRole } from '@/types/api'

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<User>
  googleLogin: (payload: { id_token?: string; email?: string; full_name?: string; phone?: string }) => Promise<User>
  register: (payload: { email: string; full_name: string; phone: string; password: string }) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  getDashboardHome: (role?: UserRole) => string
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem(TOKEN_STORAGE.USER)
    if (!raw) return null
    try {
      return JSON.parse(raw) as User
    } catch {
      return null
    }
  })
  const [isLoading, setIsLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE.ACCESS)
    if (!token) {
      setUser(null)
      setIsLoading(false)
      return
    }
    try {
      const me = await authApi.me()
      setUser(me)
      localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(me))
    } catch {
      localStorage.removeItem(TOKEN_STORAGE.ACCESS)
      localStorage.removeItem(TOKEN_STORAGE.REFRESH)
      localStorage.removeItem(TOKEN_STORAGE.USER)
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshUser()
  }, [refreshUser])

  const login = async (email: string, password: string): Promise<User> => {
    const res = await authApi.login({ email, password })
    localStorage.setItem(TOKEN_STORAGE.ACCESS, res.access)
    localStorage.setItem(TOKEN_STORAGE.REFRESH, res.refresh)
    localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(res.user))
    setUser(res.user)
    return res.user
  }

  const googleLogin = async (payload: {
    id_token?: string
    email?: string
    full_name?: string
    phone?: string
  }): Promise<User> => {
    const res = await authApi.googleLogin(payload)
    localStorage.setItem(TOKEN_STORAGE.ACCESS, res.access)
    localStorage.setItem(TOKEN_STORAGE.REFRESH, res.refresh)
    localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(res.user))
    setUser(res.user)
    return res.user
  }

  const register = async (payload: {
    email: string
    full_name: string
    phone: string
    password: string
  }): Promise<User> => {
    const res = await authApi.register(payload)
    localStorage.setItem(TOKEN_STORAGE.ACCESS, res.access)
    localStorage.setItem(TOKEN_STORAGE.REFRESH, res.refresh)
    localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(res.user))
    setUser(res.user)
    return res.user
  }

  const logout = async () => {
    const refresh = localStorage.getItem(TOKEN_STORAGE.REFRESH)
    try {
      if (refresh) await authApi.logout(refresh)
    } catch {
      // Clear local session even if token already expired
    } finally {
      localStorage.removeItem(TOKEN_STORAGE.ACCESS)
      localStorage.removeItem(TOKEN_STORAGE.REFRESH)
      localStorage.removeItem(TOKEN_STORAGE.USER)
      setUser(null)
    }
  }

  const getDashboardHome = (role?: UserRole): string => {
    const target = role ?? user?.role
    if (target === 'ADMIN') return '/admin'
    if (target === 'SUPERVISOR') return '/supervisor'
    if (target === 'TECHNICIAN') return '/technician'
    return '/customer'
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        googleLogin,
        register,
        logout,
        refreshUser,
        getDashboardHome,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
