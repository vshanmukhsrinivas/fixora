export const PHONE_REGEX = /^\d{10}$/
export const PINCODE_REGEX = /^\d{6}$/
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MAX_ADDRESS_LINE_LENGTH = 250

export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10)
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (value.trim().startsWith('+91') && digits.length === 12) {
    return digits.slice(2)
  }
  return digits
}

export function isValidPhone(value: string): boolean {
  const normalized = normalizePhone(value)
  return PHONE_REGEX.test(normalized)
}

export function getTodayDateString(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getMaxBookingDateString(): string {
  const now = new Date()
  const targetMonthIndex = now.getMonth() + 2
  const targetYear = now.getFullYear() + Math.floor(targetMonthIndex / 12)
  const targetMonth = targetMonthIndex % 12
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate()
  const clampedDay = Math.min(now.getDate(), daysInTargetMonth)
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
}

export function isValidPincode(value: string): boolean {
  return PINCODE_REGEX.test(value.trim())
}

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim())
}

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const MAX_IMAGE_SIZE_MB = 5
export const MAX_REPAIR_IMAGES = 6

export function validateImageFiles(
  incoming: File[],
  existingCount = 0,
): { accepted: File[]; errors: string[] } {
  const accepted: File[] = []
  const errors: string[] = []
  const maxBytes = MAX_IMAGE_SIZE_MB * 1024 * 1024

  for (const file of incoming) {
    if (existingCount + accepted.length >= MAX_REPAIR_IMAGES) {
      errors.push(`Maximum ${MAX_REPAIR_IMAGES} photos allowed per repair request.`)
      break
    }
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      errors.push(`${file.name}: Unsupported format (${file.type || 'unknown'}). Use JPEG, PNG, or WebP.`)
      continue
    }
    if (file.size <= 0) {
      errors.push(`${file.name}: File is empty.`)
      continue
    }
    if (file.size > maxBytes) {
      errors.push(`${file.name}: Exceeds ${MAX_IMAGE_SIZE_MB} MB limit.`)
      continue
    }
    accepted.push(file)
  }

  return { accepted, errors }
}

export function buildWhatsAppShareUrl(phone: string | null | undefined, message: string): string {
  const digits = (phone ?? '').replace(/\D/g, '')
  const normalized =
    digits.length === 10 && /^[6-9]/.test(digits) ? `91${digits}` : digits
  const encoded = encodeURIComponent(message)
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`
}
