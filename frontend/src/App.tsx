import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DashboardLayout } from '@/components/layout/DashboardLayout'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { ProtectedRoute } from '@/components/shared/ProtectedRoute'
import { AuthProvider } from '@/contexts/AuthContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { ToastProvider } from '@/contexts/ToastContext'

import { AboutPage } from '@/pages/public/AboutPage'
import { ContactPage } from '@/pages/public/ContactPage'
import { HomePage } from '@/pages/public/HomePage'
import { ServicesPage } from '@/pages/public/ServicesPage'

import { ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'

import { BookRepairPage } from '@/pages/customer/BookRepairPage'
import { CustomerDashboardPage } from '@/pages/customer/CustomerDashboardPage'
import { CustomerPaymentsPage } from '@/pages/customer/CustomerPaymentsPage'
import { CustomerProfilePage } from '@/pages/customer/CustomerProfilePage'
import { CustomerRepairDetailPage } from '@/pages/customer/CustomerRepairDetailPage'
import { CustomerSupportPage } from '@/pages/customer/CustomerSupportPage'
import { MyRepairsPage } from '@/pages/customer/MyRepairsPage'

import { TechnicianDashboardPage } from '@/pages/technician/TechnicianDashboardPage'
import { TechnicianJobDetailPage } from '@/pages/technician/TechnicianJobDetailPage'
import { TechnicianJobsPage } from '@/pages/technician/TechnicianJobsPage'

import { SupervisorDashboardPage } from '@/pages/supervisor/SupervisorDashboardPage'

import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage'
import { AdminCatalogPage } from '@/pages/admin/AdminCatalogPage'
import { AdminPaymentsPage } from '@/pages/admin/AdminPaymentsPage'
import { AdminRepairsPage } from '@/pages/admin/AdminRepairsPage'
import { AdminSupportPage } from '@/pages/admin/AdminSupportPage'
import { AdminTechniciansPage } from '@/pages/admin/AdminTechniciansPage'

import { NotificationsPage } from '@/pages/shared/NotificationsPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 20_000,
      refetchOnWindowFocus: false,
    },
  },
})

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <BrowserRouter>
            <Routes>
              {/* Public Marketing & Auth */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/technician/login" element={<LoginPage defaultRole="TECHNICIAN" lockRole />} />
                <Route path="/supervisor/login" element={<LoginPage defaultRole="SUPERVISOR" lockRole />} />
                <Route path="/admin/login" element={<LoginPage defaultRole="ADMIN" lockRole />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
              </Route>

              {/* Customer Portal */}
              <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
                <Route path="/customer" element={<DashboardLayout />}>
                  <Route index element={<CustomerDashboardPage />} />
                  <Route path="book" element={<BookRepairPage />} />
                  <Route path="repairs" element={<MyRepairsPage />} />
                  <Route path="repairs/:id" element={<CustomerRepairDetailPage />} />
                  <Route path="payments" element={<CustomerPaymentsPage />} />
                  <Route path="support" element={<CustomerSupportPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="profile" element={<CustomerProfilePage />} />
                </Route>
              </Route>

              {/* Technician Portal */}
              <Route element={<ProtectedRoute allowedRoles={['TECHNICIAN']} />}>
                <Route path="/technician" element={<DashboardLayout />}>
                  <Route index element={<TechnicianDashboardPage />} />
                  <Route path="jobs" element={<TechnicianJobsPage />} />
                  <Route path="jobs/:id" element={<TechnicianJobDetailPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                </Route>
              </Route>

              {/* Supervisor Portal */}
              <Route element={<ProtectedRoute allowedRoles={['SUPERVISOR', 'ADMIN']} />}>
                <Route path="/supervisor" element={<DashboardLayout />}>
                  <Route index element={<SupervisorDashboardPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                </Route>
              </Route>

              {/* Admin Portal */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="/admin" element={<DashboardLayout />}>
                  <Route index element={<AdminAnalyticsPage />} />
                  <Route path="repairs" element={<AdminRepairsPage />} />
                  <Route path="technicians" element={<AdminTechniciansPage />} />
                  <Route path="catalog" element={<AdminCatalogPage />} />
                  <Route path="payments" element={<AdminPaymentsPage />} />
                  <Route path="support" element={<AdminSupportPage />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
