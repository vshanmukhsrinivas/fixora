import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '—'
  const num = typeof amount === 'string' ? Number.parseFloat(amount) : amount
  if (Number.isNaN(num)) return '—'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

export function formatStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export type BadgeTone = 'default' | 'info' | 'warning' | 'success' | 'danger' | 'neutral'

export function getRepairStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'REQUEST_SUBMITTED':
    case 'UNDER_REVIEW':
      return 'neutral'
    case 'TECHNICIAN_ASSIGNED':
    case 'DEVICE_RECEIVED':
    case 'DIAGNOSIS_IN_PROGRESS':
      return 'info'
    case 'QUOTATION_SENT':
    case 'CUSTOMER_APPROVAL_PENDING':
    case 'AWAITING_SPARE_PARTS':
      return 'warning'
    case 'REPAIR_IN_PROGRESS':
    case 'QUALITY_CHECK':
      return 'default'
    case 'REPAIR_COMPLETED':
    case 'READY_FOR_DELIVERY':
    case 'DELIVERED':
    case 'CLOSED':
      return 'success'
    case 'REJECTED':
    case 'CANCELLED':
    case 'REPAIR_NOT_POSSIBLE':
      return 'danger'
    default:
      return 'neutral'
  }
}
