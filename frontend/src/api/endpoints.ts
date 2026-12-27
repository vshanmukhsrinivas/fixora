import { apiClient } from './client'
import type {
  Address,
  AdminAnalyticsStats,
  Brand,
  ChatbotResponse,
  CustomerDashboardStats,
  CustomerProfile,
  DeviceCategory,
  DeviceConditionInput,
  DeviceModel,
  Diagnosis,
  NotificationItem,
  PaginatedResponse,
  Payment,
  Quotation,
  RepairAssignment,
  RepairDetail,
  RepairEscalation,
  RepairEstimateResponse,
  RepairListItem,
  ReviewItem,
  ServiceArea,
  SuggestedIssue,
  SupervisorDashboardStats,
  SupportTicket,
  TechnicianDashboardStats,
  TechnicianProfile,
  TimeSlot,
  TrackingTimeline,
  TriageAnswer,
  TriageResponse,
  User,
  ValidateModelResponse,
} from '@/types/api'

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    apiClient.post<{ access: string; refresh: string; user: User }>('/auth/login/', payload).then((r) => r.data),
  googleLogin: (payload: { id_token?: string; email?: string; full_name?: string; phone?: string }) =>
    apiClient.post<{ access: string; refresh: string; user: User }>('/auth/google/', payload).then((r) => r.data),
  register: (payload: { email: string; full_name: string; phone: string; password: string }) =>
    apiClient.post<{ access: string; refresh: string; user: User }>('/auth/register/', payload).then((r) => r.data),
  logout: (refresh: string) => apiClient.post('/auth/logout/', { refresh }),
  me: () => apiClient.get<User>('/auth/me/').then((r) => r.data),
  changePassword: (payload: { old_password: string; new_password: string }) =>
    apiClient.post('/auth/change-password/', payload).then((r) => r.data),
  requestPasswordReset: (email: string) =>
    apiClient.post('/auth/password-reset/', { email }).then((r) => r.data),
  confirmPasswordReset: (payload: { token: string; new_password: string }) =>
    apiClient.post('/auth/password-reset/confirm/', payload).then((r) => r.data),
  listUsers: (params?: Record<string, string>) =>
    apiClient.get<PaginatedResponse<User>>('/auth/users/', { params }).then((r) => r.data),
  toggleUserStatus: (id: string, is_active: boolean) =>
    apiClient.patch<User>(`/auth/users/${id}/status/`, { is_active }).then((r) => r.data),
}

export const customerApi = {
  getProfile: () => apiClient.get<CustomerProfile>('/customers/profile/').then((r) => r.data),
  updateProfile: (payload: Partial<CustomerProfile>) =>
    apiClient.patch<CustomerProfile>('/customers/profile/', payload).then((r) => r.data),
  listAddresses: () =>
    apiClient.get<PaginatedResponse<Address> | Address[]>('/customers/addresses/').then((r) =>
      Array.isArray(r.data) ? r.data : r.data.results,
    ),
  createAddress: (payload: Omit<Address, 'id'>) =>
    apiClient.post<Address>('/customers/addresses/', payload).then((r) => r.data),
  updateAddress: (id: string, payload: Partial<Address>) =>
    apiClient.patch<Address>(`/customers/addresses/${id}/`, payload).then((r) => r.data),
  deleteAddress: (id: string) => apiClient.delete(`/customers/addresses/${id}/`),
}

export const catalogApi = {
  listCategories: () => apiClient.get<DeviceCategory[]>('/devices/categories/').then((r) => r.data),
  createCategory: (payload: Partial<DeviceCategory>) =>
    apiClient.post<DeviceCategory>('/devices/categories/', payload).then((r) => r.data),
  listBrands: (categoryId?: string) =>
    apiClient
      .get<Brand[]>('/devices/brands/', { params: categoryId ? { category: categoryId } : undefined })
      .then((r) => r.data),
  createBrand: (payload: { name: string; slug: string }) =>
    apiClient.post<Brand>('/devices/brands/', payload).then((r) => r.data),
  listModels: (params?: { category?: string; brand?: string }) =>
    apiClient.get<DeviceModel[]>('/devices/models/', { params }).then((r) => r.data),
  triage: (payload: { category_id: string; answers: TriageAnswer[] }) =>
    apiClient.post<TriageResponse>('/devices/triage/', payload).then((r) => r.data),
  estimate: (payload: {
    category_id: string
    device_model_id?: string | null
    issue_id?: string | null
    condition: DeviceConditionInput
  }) => apiClient.post<RepairEstimateResponse>('/devices/estimate/', payload).then((r) => r.data),
  validateModel: (payload: {
    category_id: string
    brand_id?: string | null
    brand_name?: string
    model_name: string
  }) => apiClient.post<ValidateModelResponse>('/devices/validate-model/', payload).then((r) => r.data),
  createModel: (payload: { category: string; brand: string; name: string; model_code?: string }) =>
    apiClient.post<DeviceModel>('/devices/models/', payload).then((r) => r.data),
  listIssues: (category?: string) =>
    apiClient.get<SuggestedIssue[]>('/devices/issues/', { params: category ? { category } : undefined }).then((r) => r.data),
  listServiceAreas: () => apiClient.get<ServiceArea[]>('/devices/service-areas/').then((r) => r.data),
  createServiceArea: (payload: Omit<ServiceArea, 'id'>) =>
    apiClient.post<ServiceArea>('/devices/service-areas/', payload).then((r) => r.data),
  checkCoverage: (postal_code: string) =>
    apiClient
      .get<{ covered: boolean; area?: ServiceArea; available_areas?: ServiceArea[] }>(
        '/devices/service-areas/check-coverage/',
        {
          params: { postal_code },
        },
      )
      .then((r) => r.data),
  listTimeSlots: () => apiClient.get<TimeSlot[]>('/devices/time-slots/').then((r) => r.data),
}

export const repairsApi = {
  list: (params?: Record<string, string | number>) =>
    apiClient.get<PaginatedResponse<RepairListItem>>('/repairs/', { params }).then((r) => r.data),
  get: (id: string) => apiClient.get<RepairDetail>(`/repairs/${id}/`).then((r) => r.data),
  create: (payload: Record<string, unknown>) =>
    apiClient.post<RepairDetail>('/repairs/', payload).then((r) => r.data),
  uploadImages: (repairId: string, files: File[]) => {
    const form = new FormData()
    files.forEach((f) => form.append('images', f))
    return apiClient
      .post(`/repairs/${repairId}/images/`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
  transition: (repairId: string, payload: { status: string; note?: string }) =>
    apiClient.post<RepairDetail>(`/repairs/${repairId}/transition/`, payload).then((r) => r.data),
  getTracking: (repairId: string) =>
    apiClient.get<TrackingTimeline>(`/tracking/repairs/${repairId}/`).then((r) => r.data),
}

export const techniciansApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<PaginatedResponse<TechnicianProfile>>('/technicians/', { params }).then((r) => r.data),
  create: (payload: Record<string, unknown>) =>
    apiClient.post<TechnicianProfile>('/technicians/', payload).then((r) => r.data),
  update: (id: string, payload: Record<string, unknown>) =>
    apiClient.patch<TechnicianProfile>(`/technicians/${id}/`, payload).then((r) => r.data),
  deactivate: (id: string) =>
    apiClient.post<TechnicianProfile>(`/technicians/${id}/deactivate/`).then((r) => r.data),
  me: () => apiClient.get<TechnicianProfile>('/technicians/me/').then((r) => r.data),
  updateMe: (payload: { is_available?: boolean; bio?: string }) =>
    apiClient.patch<TechnicianProfile>('/technicians/me/', payload).then((r) => r.data),
  myJobs: (params?: Record<string, string | number>) =>
    apiClient.get<PaginatedResponse<RepairListItem>>('/technicians/jobs/', { params }).then((r) => r.data),
}

export const assignmentsApi = {
  list: (repairRequestId?: string) =>
    apiClient
      .get<PaginatedResponse<RepairAssignment>>('/assignments/', {
        params: repairRequestId ? { repair_request: repairRequestId } : undefined,
      })
      .then((r) => r.data.results),
  assign: (repairId: string, payload: { technician_id: string; note?: string }) =>
    apiClient.post<RepairAssignment>(`/assignments/repairs/${repairId}/assign/`, payload).then((r) => r.data),
  respond: (
    assignmentId: string,
    payload: { accept: boolean; note?: string; estimated_completion_date?: string | null },
  ) =>
    apiClient.post<RepairAssignment>(`/assignments/${assignmentId}/respond/`, payload).then((r) => r.data),
}

export const diagnosisApi = {
  get: (repairId: string) =>
    apiClient.get<Diagnosis | null>(`/diagnosis/repairs/${repairId}/`).then((r) => r.data),
  save: (repairId: string, payload: Record<string, unknown>) =>
    apiClient.post<Diagnosis>(`/diagnosis/repairs/${repairId}/`, payload).then((r) => r.data),
  uploadImages: (repairId: string, files: File[]) => {
    const form = new FormData()
    files.forEach((f) => form.append('images', f))
    return apiClient
      .post(`/diagnosis/repairs/${repairId}/images/`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
}

export const quotationsApi = {
  listForRepair: (repairId: string) =>
    apiClient.get<Quotation[]>(`/quotations/repairs/${repairId}/`).then((r) => r.data),
  create: (repairId: string, payload: Record<string, unknown>) =>
    apiClient.post<Quotation>(`/quotations/repairs/${repairId}/`, payload).then((r) => r.data),
  approve: (id: string, note = '') =>
    apiClient.post<Quotation>(`/quotations/${id}/approve/`, { note }).then((r) => r.data),
  reject: (id: string, note: string) =>
    apiClient.post<Quotation>(`/quotations/${id}/reject/`, { note }).then((r) => r.data),
  clarify: (id: string, note: string) =>
    apiClient.post<Quotation>(`/quotations/${id}/clarify/`, { note }).then((r) => r.data),
}

export const paymentsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<PaginatedResponse<Payment>>('/payments/', { params }).then((r) => r.data),
  createOrder: (payload: { repair_request_id: string; method: string }) =>
    apiClient
      .post<{
        payment: Payment
        razorpay_key_id: string
        order_id: string
        amount_paise: number
        currency: string
        sandbox_mode: boolean
      }>('/payments/create-order/', payload)
      .then((r) => r.data),
  sandboxSimulate: (gateway_order_id: string) =>
    apiClient
      .post<{ gateway_order_id: string; gateway_payment_id: string; gateway_signature: string }>(
        '/payments/sandbox-simulate/',
        { gateway_order_id },
      )
      .then((r) => r.data),
  verify: (payload: {
    gateway_order_id: string
    gateway_payment_id: string
    gateway_signature: string
    method?: string
  }) => apiClient.post('/payments/verify/', payload).then((r) => r.data),
  refund: (paymentId: string, reason: string) =>
    apiClient.post<Payment>(`/payments/${paymentId}/refund/`, { reason }).then((r) => r.data),
  downloadInvoiceBlob: (invoiceId: string) =>
    apiClient.get<Blob>(`/payments/invoices/${invoiceId}/download/`, { responseType: 'blob' }).then((r) => r.data),
}

export const notificationsApi = {
  list: (params?: Record<string, string>) =>
    apiClient
      .get<PaginatedResponse<NotificationItem> & { unread_count?: number }>('/notifications/', { params })
      .then((r) => r.data),
  markRead: (id: string) =>
    apiClient.post<NotificationItem>(`/notifications/${id}/read/`).then((r) => r.data),
  markAllRead: () => apiClient.post('/notifications/mark-all-read/').then((r) => r.data),
}

export const feedbackApi = {
  listPublicReviews: () =>
    apiClient.get<PaginatedResponse<ReviewItem>>('/feedback/reviews/', { params: { public: 'true' } }).then((r) => r.data.results),
  createReview: (payload: {
    repair_request: string
    rating: number
    technician_rating?: number
    comment: string
    technician_comment?: string
  }) => apiClient.post<ReviewItem>('/feedback/reviews/', payload).then((r) => r.data),
  listTickets: (params?: Record<string, string>) =>
    apiClient.get<PaginatedResponse<SupportTicket>>('/feedback/support-tickets/', { params }).then((r) => r.data),
  createTicket: (payload: { repair_request?: string; category: string; subject: string; description: string }) =>
    apiClient.post<SupportTicket>('/feedback/support-tickets/', payload).then((r) => r.data),
  respondTicket: (id: string, payload: { status: string; admin_response: string }) =>
    apiClient.post<SupportTicket>(`/feedback/support-tickets/${id}/respond/`, payload).then((r) => r.data),
  listEscalations: (params?: Record<string, string>) =>
    apiClient.get<PaginatedResponse<RepairEscalation>>('/feedback/escalations/', { params }).then((r) => r.data),
  createEscalation: (payload: {
    repair_request: string
    category: string
    priority: string
    subject: string
    description: string
  }) => apiClient.post<RepairEscalation>('/feedback/escalations/', payload).then((r) => r.data),
  respondEscalation: (id: string, payload: { status: string; supervisor_notes: string }) =>
    apiClient.post<RepairEscalation>(`/feedback/escalations/${id}/respond/`, payload).then((r) => r.data),
  submitContact: (payload: { name: string; email: string; phone?: string; subject: string; message: string }) =>
    apiClient.post('/feedback/contact/', payload).then((r) => r.data),
}

export const dashboardApi = {
  customer: () => apiClient.get<CustomerDashboardStats>('/dashboard/customer/').then((r) => r.data),
  technician: () => apiClient.get<TechnicianDashboardStats>('/dashboard/technician/').then((r) => r.data),
  supervisor: () => apiClient.get<SupervisorDashboardStats>('/dashboard/supervisor/').then((r) => r.data),
  admin: () => apiClient.get<AdminAnalyticsStats>('/admin/analytics/').then((r) => r.data),
}

export const chatbotApi = {
  ask: (message: string) =>
    apiClient.post<ChatbotResponse>('/chatbot/ask/', { message }).then((r) => r.data),
}
