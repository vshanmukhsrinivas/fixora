export type UserRole = 'CUSTOMER' | 'TECHNICIAN' | 'SUPERVISOR' | 'ADMIN'

export interface User {
  id: string
  email: string
  full_name: string
  phone: string
  role: UserRole
  is_verified: boolean
  is_active: boolean
  date_joined: string
}

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface CustomerProfile {
  id: string
  email: string
  full_name: string
  phone: string
  preferred_contact_method: 'EMAIL' | 'PHONE' | 'WHATSAPP'
  alternate_phone: string
}

export interface Address {
  id: string
  label: string
  recipient_name: string
  phone: string
  line1: string
  line2: string
  landmark: string
  city: string
  state: string
  postal_code: string
  is_default: boolean
}

export interface SuggestedIssue {
  id: string
  category: string
  category_name: string
  title: string
  symptom_code: string
  description: string
  base_part_cost?: string
  base_labour_cost?: string
  estimated_starting_price: string | null
  is_popular: boolean
  is_active: boolean
}

export interface DeviceCategory {
  id: string
  name: string
  slug: string
  description: string
  icon_name: string
  supports_onsite: boolean
  starting_price: string | null
  display_order: number
  is_active: boolean
  suggested_issues: SuggestedIssue[]
}

export interface Brand {
  id: string
  name: string
  slug: string
  logo_url?: string
  is_active: boolean
}

export interface DeviceModel {
  id: string
  category: string
  category_name: string
  brand: string
  brand_name: string
  name: string
  model_code: string
  launch_date?: string | null
  tier_multiplier: string
  is_active: boolean
}

export interface TriageAnswer {
  question_id: string
  answer: string
}

export interface TriageResponse {
  status: 'IN_PROGRESS' | 'RESOLVED'
  step_number?: number
  estimated_max_steps?: number
  question?: {
    id: string
    prompt: string
    help_text: string
    options: Array<{ value: string; label: string }>
  }
  matched_issue?: {
    id: string | null
    title: string
    symptom_code: string
    description: string
  }
  reasoning?: string
  recommended_condition_defaults?: Partial<DeviceConditionInput>
}

export interface DeviceConditionInput {
  powers_on: boolean
  physical_damage: 'NONE' | 'MINOR' | 'SEVERE'
  liquid_exposure: boolean
  severity: 'LOW' | 'MODERATE' | 'HIGH'
  age_years: number
}

export interface RepairEstimateResponse {
  category_name: string
  device_name: string
  issue_title: string
  parts_estimate: string
  labour_estimate: string
  condition_adjustment: string
  estimated_min: string
  estimated_max: string
  currency: string
  factors_applied: Array<{ label: string; impact: string }>
  recommended_service_type: ServiceType
  disclaimer: string
}

export interface ValidateModelResponse {
  valid: boolean
  error: string | null
  detected_brand: {
    id: string | null
    slug: string
    name: string
  } | null
  suggestions: Array<{
    id: string
    name: string
    launch_date: string | null
  }>
}

export interface ServiceArea {
  id: string
  city: string
  state: string
  postal_code: string
  is_doorstep_supported: boolean
  is_onsite_supported: boolean
  is_active: boolean
}

export interface TimeSlot {
  id: string
  label: string
  start_time: string
  end_time: string
  max_bookings_per_day: number
  is_active: boolean
}

export type ServiceType = 'DOORSTEP_PICKUP' | 'WALK_IN' | 'ON_SITE'
export type NotificationChannel = 'AUTO' | 'EMAIL_ONLY' | 'WHATSAPP_SMS' | 'ALL'

export interface RepairListItem {
  id: string
  reference_code: string
  customer: string
  customer_name: string
  device_name: string
  category_name: string
  service_type: ServiceType
  scheduled_date: string
  estimated_completion_date?: string | null
  time_slot_label: string
  status: string
  assigned_technician_name: string | null
  assigned_supervisor_name?: string | null
  is_quotation_approved: boolean
  latest_quotation_amount: string | null
  latest_quotation_status: string | null
  created_at: string
  updated_at: string
}

export interface RepairImage {
  id: string
  caption: string
  file_size: number
  content_type: string
  file_url: string
  created_at: string
}

export interface RepairStatusHistoryEntry {
  id: string
  from_status: string
  to_status: string
  changed_by_name: string
  changed_by_role: string
  note: string
  created_at: string
}

export interface RepairDetail {
  id: string
  reference_code: string
  customer: string
  customer_name: string
  device: {
    id: string
    category: string
    category_name: string
    brand_name: string
    model_name: string
    is_model_verified: boolean
    approximate_age: string
    warranty_status: string
    serial_number: string
  }
  service_type: ServiceType
  pickup_address: string | null
  address_snapshot: Record<string, string>
  contact_name: string
  contact_phone: string
  contact_email: string
  notification_channel: NotificationChannel
  scheduled_date: string
  estimated_completion_date?: string | null
  time_slot: TimeSlot
  issue_description: string
  status: string
  assigned_technician: string | null
  assigned_technician_info: {
    id: string
    user_id: string
    full_name: string
    phone: string
    employee_code: string
    years_experience: number
    average_rating?: number | null
    review_count?: number
  } | null
  assigned_supervisor?: string | null
  assigned_supervisor_info?: {
    id: string
    full_name: string
    email: string
    phone: string
    role: UserRole
  } | null
  is_quotation_approved: boolean
  allowed_next_statuses: string[]
  issues: Array<{ id: string; title: string; notes: string }>
  images: RepairImage[]
  status_history: RepairStatusHistoryEntry[]
  has_review: boolean
  escalations?: RepairEscalation[]
  created_at: string
  updated_at: string
}

export interface Diagnosis {
  id: string
  repair_request: string
  technician: string
  technician_name: string
  diagnosis_summary: string
  identified_faults: string[]
  recommended_repair: string
  required_parts_notes: string
  estimated_completion_date: string | null
  images: RepairImage[]
  created_at: string
  updated_at: string
}

export interface QuotationItem {
  id: string
  item_type: 'PART' | 'LABOUR' | 'TAX' | 'OTHER'
  description: string
  quantity: number
  unit_price: string
  line_total: string
}

export interface Quotation {
  id: string
  repair_request: string
  repair_reference: string
  created_by_name: string
  version: number
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CLARIFICATION_REQUESTED' | 'SUPERSEDED'
  parts_cost: string
  labour_cost: string
  tax_amount: string
  other_charges: string
  total_amount: string
  estimated_completion_date: string | null
  valid_until: string | null
  notes: string
  customer_note: string
  responded_at: string | null
  items: QuotationItem[]
  created_at: string
}

export interface Invoice {
  id: string
  invoice_number: string
  payment: string
  repair_request: string
  repair_reference: string
  customer_name: string
  customer_email: string
  billing_address: Record<string, string>
  line_items: Array<{
    item_type: string
    description: string
    quantity: number
    unit_price: string
    line_total: string
  }>
  subtotal: string
  tax_amount: string
  total_amount: string
  payment_status: string
  payment_method: string
  gateway_payment_id: string
  issued_at: string
}

export interface Payment {
  id: string
  repair_request: string
  repair_reference: string
  quotation: string
  customer_email: string
  amount: string
  currency: string
  gateway: string
  method: string
  gateway_order_id: string
  gateway_payment_id: string
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED'
  failure_reason: string
  refund_reference: string
  refund_reason: string
  paid_at: string | null
  refunded_at: string | null
  invoice: Invoice | null
  created_at: string
}

export interface TechnicianProfile {
  id: string
  user_id: string
  email: string
  full_name: string
  phone: string
  is_active: boolean
  employee_code: string
  skills: DeviceCategory[]
  service_areas: ServiceArea[]
  bio: string
  years_experience: number
  is_available: boolean
  max_concurrent_jobs: number
  active_jobs_count: number
  average_rating?: number | null
  review_count?: number
}

export interface RepairAssignment {
  id: string
  repair_request: string
  repair_reference: string
  technician: string
  technician_name: string
  assigned_by_name: string
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REASSIGNED'
  note: string
  estimated_completion_date?: string | null
  responded_at: string | null
  created_at: string
}

export interface NotificationDelivery {
  id: string
  channel: 'IN_APP' | 'EMAIL' | 'WHATSAPP' | 'SMS'
  recipient: string
  status: 'SENT' | 'FAILED' | 'SKIPPED'
  provider: string
  provider_message_id: string
  message_preview: string
  created_at: string
}

export interface NotificationItem {
  id: string
  repair_request: string | null
  repair_reference: string | null
  event_type: string
  title: string
  message: string
  is_read: boolean
  read_at: string | null
  deliveries?: NotificationDelivery[]
  created_at: string
}

export interface ReviewItem {
  id: string
  repair_request: string
  repair_reference: string
  device_name: string
  customer_name: string
  technician?: string | null
  technician_name?: string | null
  rating: number
  technician_rating?: number | null
  comment: string
  technician_comment?: string
  created_at: string
}

export type EscalationCategory =
  | 'DELAY'
  | 'QUALITY'
  | 'PARTS_ISSUE'
  | 'PRICING_DISPUTE'
  | 'CUSTOMER_UNREACHABLE'
  | 'TECHNICAL_BLOCKER'
  | 'OTHER'

export type EscalationPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface RepairEscalation {
  id: string
  escalation_code: string
  repair_request: string
  repair_reference?: string
  device_name?: string
  raised_by: string
  raised_by_name: string
  raised_by_role: UserRole
  supervisor?: string | null
  supervisor_name?: string | null
  category: EscalationCategory
  priority: EscalationPriority
  subject: string
  description: string
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED'
  supervisor_notes: string
  resolved_at: string | null
  created_at: string
}

export interface SupportTicket {
  id: string
  ticket_code: string
  customer_name: string
  customer_email: string
  repair_request: string | null
  repair_reference: string | null
  category: 'DELAY' | 'QUOTATION' | 'PAYMENT' | 'QUALITY' | 'OTHER'
  subject: string
  description: string
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
  admin_response: string
  resolved_at: string | null
  created_at: string
}

export interface TrackingTimeline {
  reference_code: string
  current_status: string
  milestones: Array<{
    status: string
    label: string
    completed: boolean
    timestamp: string | null
    is_current: boolean
  }>
  history: RepairStatusHistoryEntry[]
}

export interface CustomerDashboardStats {
  total_repairs: number
  active_repairs: number
  completed_repairs: number
  quotations_awaiting_approval: number
  recent_repairs: RepairListItem[]
}

export interface TechnicianDashboardStats {
  total_assigned: number
  pending_acceptance: number
  active_jobs: number
  completed_jobs: number
  recent_jobs: RepairListItem[]
}

export interface AdminAnalyticsStats {
  total_customers: number
  total_technicians: number
  active_technicians: number
  total_requests: number
  pending_requests: number
  active_repairs: number
  completed_repairs: number
  completion_rate: number
  total_revenue: string
  total_refunded: string
  open_support_tickets: number
  open_escalations?: number
  status_breakdown: Array<{ status: string; count: number }>
  category_breakdown: Array<{ category: string; count: number }>
  recent_requests: RepairListItem[]
}

export interface SupervisorDashboardStats {
  total_supervised: number
  active_supervised: number
  completed_supervised: number
  open_escalations: number
  critical_escalations: number
  unassigned_repairs: number
  recent_repairs: RepairListItem[]
  escalations: RepairEscalation[]
}

export interface ChatbotSource {
  title: string
  category: string
  score: number
}

export interface ChatbotQuickAction {
  label: string
  route: string
}

export interface ChatbotResponse {
  answer: string
  mode: 'gemini' | 'grounded_local'
  quick_actions: ChatbotQuickAction[]
}
