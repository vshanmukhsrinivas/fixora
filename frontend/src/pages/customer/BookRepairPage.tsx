import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight, MessageCircle, Upload, X } from 'lucide-react'
import { catalogApi, customerApi, repairsApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { cn, formatCurrency } from '@/lib/utils'
import {
  buildWhatsAppShareUrl,
  getMaxBookingDateString,
  getTodayDateString,
  isValidEmail,
  isValidPhone,
  isValidPincode,
  MAX_ADDRESS_LINE_LENGTH,
  normalizePhone,
  sanitizePhoneInput,
  validateImageFiles,
} from '@/lib/validation'
import { BOOKING_PREFILL_KEY } from '@/pages/public/ServicesPage'
import { BrandLogo } from '@/components/shared/BrandLogo'
import type { NotificationChannel, RepairDetail, ServiceType, ValidateModelResponse } from '@/types/api'

interface BookingPrefill {
  categoryId?: string
  brandId?: string
  brandName?: string
  modelId?: string
  modelName?: string
  approximateAge?: string
  suggestedIssueIds?: string[]
  issueDescription?: string
  serviceType?: ServiceType
}

function loadBookingPrefill(state: unknown): BookingPrefill {
  if (state && typeof state === 'object') {
    return state as BookingPrefill
  }
  return {}
}

const STEPS = [
  'Category',
  'Device Details',
  'Problem',
  'Photos',
  'Service Type',
  'Schedule & Address',
  'Review & Submit',
]

export function BookRepairPage() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const prefill = useMemo(() => {
    const p = loadBookingPrefill(location.state)
    if (!location.state) {
      sessionStorage.removeItem(BOOKING_PREFILL_KEY)
    }
    return p
  }, [location.state])

  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  // Always start at Step 1 (index 0) so users can confirm Category, Device Details, and Problem before Photos
  const [step, setStep] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [createdRepair, setCreatedRepair] = useState<RepairDetail | null>(null)

  // Step 1
  const [categoryId, setCategoryId] = useState(searchParams.get('category') ?? prefill.categoryId ?? '')
  // Step 2
  const [brandId, setBrandId] = useState(prefill.brandId ?? '')
  const [brandName, setBrandName] = useState(prefill.brandName ?? '')
  const [modelId, setModelId] = useState(prefill.modelId ?? '')
  const [modelName, setModelName] = useState(prefill.modelName ?? '')
  const [modelValidation, setModelValidation] = useState<ValidateModelResponse | null>(null)
  const [approximateAge, setApproximateAge] = useState(prefill.approximateAge ?? '')
  const [warrantyStatus, setWarrantyStatus] = useState('UNKNOWN')
  const [serialNumber, setSerialNumber] = useState('')
  // Step 3
  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>(prefill.suggestedIssueIds ?? [])
  const [issueDescription, setIssueDescription] = useState(prefill.issueDescription ?? '')
  // Step 4
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  // Step 5
  const [serviceType, setServiceType] = useState<ServiceType>(prefill.serviceType ?? 'DOORSTEP_PICKUP')
  // Step 6
  const [scheduledDate, setScheduledDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().split('T')[0]
  })
  const [timeSlotId, setTimeSlotId] = useState('')
  const [addressId, setAddressId] = useState('')
  const [contactName, setContactName] = useState(user?.full_name ?? '')
  const [contactPhone, setContactPhone] = useState(() => normalizePhone(user?.phone ?? '').slice(0, 10))
  const [contactEmail, setContactEmail] = useState(user?.email ?? '')
  const [notificationChannel, setNotificationChannel] = useState<NotificationChannel>('AUTO')
  // Inline new address form
  const [showNewAddress, setShowNewAddress] = useState(false)
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    recipient_name: user?.full_name ?? '',
    phone: normalizePhone(user?.phone ?? '').slice(0, 10),
    line1: '',
    line2: '',
    landmark: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '',
    is_default: true,
  })

  const todayDateStr = getTodayDateString()
  const maxBookingDateStr = getMaxBookingDateString()
  const dateInRange = scheduledDate >= todayDateStr && scheduledDate <= maxBookingDateStr

  const { data: categories = [] } = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: catalogApi.listCategories,
  })
  const { data: brands = [] } = useQuery({
    queryKey: ['catalog-brands', categoryId],
    queryFn: () => catalogApi.listBrands(categoryId || undefined),
  })
  const { data: models = [] } = useQuery({
    queryKey: ['catalog-models', categoryId, brandId],
    queryFn: () =>
      catalogApi.listModels({
        category: categoryId || undefined,
        brand: brandId || undefined,
      }),
    enabled: Boolean(categoryId),
  })
  const { data: timeSlots = [] } = useQuery({
    queryKey: ['catalog-timeslots'],
    queryFn: catalogApi.listTimeSlots,
  })
  const { data: serviceAreas = [] } = useQuery({
    queryKey: ['catalog-service-areas'],
    queryFn: catalogApi.listServiceAreas,
  })
  const { data: addresses = [], refetch: refetchAddresses } = useQuery({
    queryKey: ['customer-addresses'],
    queryFn: customerApi.listAddresses,
  })

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId),
    [categories, categoryId],
  )

  const effectiveTimeSlotId = timeSlotId || timeSlots[0]?.id || ''
  const effectiveAddressId = addressId || addresses.find((a) => a.is_default)?.id || addresses[0]?.id || ''

  useEffect(() => {
    if (!categoryId || modelId || !modelName.trim()) {
      setModelValidation(null)
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await catalogApi.validateModel({
          category_id: categoryId,
          brand_id: brandId || null,
          brand_name: brandName,
          model_name: modelName.trim(),
        })
        setModelValidation(res)
      } catch {
        setModelValidation(null)
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [categoryId, brandId, brandName, modelId, modelName])

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? [])
    const { accepted, errors } = validateImageFiles(incoming, files.length)
    if (errors.length > 0) {
      setFileError(errors.join(' '))
      toast({ title: 'Some photos were rejected', description: errors[0], variant: 'error' })
    } else {
      setFileError(null)
    }
    if (accepted.length > 0) {
      setFiles((prev) => [...prev, ...accepted])
    }
    e.target.value = ''
  }

  const handleSaveNewAddress = async () => {
    if (!isValidPhone(newAddr.phone)) {
      toast({ title: 'Invalid phone number', description: 'Enter an exact 10-digit mobile number.', variant: 'error' })
      return
    }
    if (!isValidPincode(newAddr.postal_code)) {
      toast({ title: 'Select a serviceable pincode', description: 'Choose a pincode from the dropdown.', variant: 'error' })
      return
    }
    if (newAddr.line1.trim().length < 4 || newAddr.line1.length > MAX_ADDRESS_LINE_LENGTH) {
      toast({ title: 'Invalid address', description: 'Address must be between 4 and 250 characters.', variant: 'error' })
      return
    }
    try {
      const created = await customerApi.createAddress(newAddr)
      await refetchAddresses()
      setAddressId(created.id)
      setShowNewAddress(false)
      toast({ title: 'Address saved', variant: 'success' })
    } catch (err) {
      toast({ title: 'Failed to save address', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const phoneValid = isValidPhone(contactPhone)
  const emailValid = contactEmail.trim() === '' || isValidEmail(contactEmail)

  const canProceed = (): boolean => {
    if (step === 0) return Boolean(categoryId)
    if (step === 1) {
      const hasBrandAndModel = Boolean((brandId || brandName.trim()) && (modelId || modelName.trim()))
      if (!hasBrandAndModel) return false
      if (!modelId && modelValidation && !modelValidation.valid) return false
      return true
    }
    if (step === 2) return issueDescription.trim().length >= 5
    if (step === 5) {
      if (!scheduledDate || !dateInRange || !effectiveTimeSlotId) return false
      if (serviceType !== 'WALK_IN' && !effectiveAddressId) return false
      if (contactName.trim().length < 2 || !phoneValid || !emailValid) return false
      return true
    }
    return true
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    try {
      const selectedBrand = brands.find((b) => b.id === brandId)
      const selectedModel = models.find((m) => m.id === modelId)

      const payload: Record<string, unknown> = {
        category: categoryId,
        brand: brandId || null,
        device_model: modelId || null,
        brand_name: brandName.trim() || selectedBrand?.name || '',
        model_name: modelName.trim() || selectedModel?.name || '',
        approximate_age: approximateAge,
        warranty_status: warrantyStatus,
        serial_number: serialNumber,
        suggested_issue_ids: selectedIssueIds,
        issue_description: issueDescription.trim(),
        service_type: serviceType,
        pickup_address: serviceType === 'WALK_IN' ? null : effectiveAddressId,
        contact_name: contactName.trim(),
        contact_phone: contactPhone.trim(),
        contact_email: contactEmail.trim(),
        notification_channel: notificationChannel,
        scheduled_date: scheduledDate,
        time_slot: effectiveTimeSlotId,
      }

      const repair = await repairsApi.create(payload)
      if (files.length > 0) {
        await repairsApi.uploadImages(repair.id, files)
      }
      sessionStorage.removeItem(BOOKING_PREFILL_KEY)
      await queryClient.invalidateQueries({ queryKey: ['customer-dashboard'] })
      await queryClient.invalidateQueries({ queryKey: ['customer-repairs'] })
      setCreatedRepair(repair)
      toast({
        title: `Booking ${repair.reference_code} confirmed`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Could not submit repair request',
        description: extractApiErrorMessage(err),
        variant: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (createdRepair) {
    const whatsappAckText =
      `Fixora Appointment Confirmed (${createdRepair.reference_code})\n` +
      `Device: ${createdRepair.device.brand_name} ${createdRepair.device.model_name}\n` +
      `Service: ${createdRepair.service_type.replace('_', ' ')}\n` +
      `Schedule: ${createdRepair.scheduled_date} (${createdRepair.time_slot.label})`
    const whatsappHref = buildWhatsAppShareUrl(createdRepair.contact_phone, whatsappAckText)

    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="space-y-5 py-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Repair Request Confirmed!</h1>
            <p className="mt-1 text-sm text-slate-600">
              Your request has been logged with reference{' '}
              <span className="font-mono font-bold text-blue-600">{createdRepair.reference_code}</span>.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-left text-sm space-y-1.5">
            <p><strong>Device:</strong> {createdRepair.device.brand_name} {createdRepair.device.model_name}</p>
            <p><strong>Scheduled:</strong> {createdRepair.scheduled_date} ({createdRepair.time_slot.label})</p>
            <p>
              <strong>Acknowledgements &amp; Progress Alerts Sent To:</strong>{' '}
              {createdRepair.contact_email
                ? `Email (${createdRepair.contact_email}), WhatsApp & SMS (${createdRepair.contact_phone}), and Dashboard`
                : `WhatsApp & SMS (${createdRepair.contact_phone}) and Dashboard`}
            </p>
            <p><strong>Next Step:</strong> Our coordinator will assign a certified technician for inspection &amp; diagnosis.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
              <Button type="button" className="bg-emerald-600 text-white hover:bg-emerald-700">
                <MessageCircle className="h-4 w-4" /> Send via WhatsApp
              </Button>
            </a>
            <Link to={`/customer/repairs/${createdRepair.id}`}>
              <Button>View Repair Status</Button>
            </Link>
            <Link to="/customer">
              <Button variant="outline">Back to Dashboard</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Book a Repair</h1>
        <p className="text-sm text-slate-500">
          Step {step + 1} of {STEPS.length} — {STEPS[step]}
        </p>
      </div>

      {/* Stepper Header */}
      <div className="grid grid-cols-7 gap-1.5">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            disabled={idx > step}
            onClick={() => idx < step && setStep(idx)}
            className={cn(
              'rounded-lg border px-2 py-2 text-center text-[11px] font-medium transition-colors',
              idx === step && 'border-blue-600 bg-blue-50 text-blue-700',
              idx < step && 'border-emerald-200 bg-emerald-50 text-emerald-700',
              idx > step && 'border-slate-200 bg-white text-slate-400',
            )}
          >
            <span className="hidden sm:inline">{idx + 1}. {label}</span>
            <span className="sm:hidden">{idx + 1}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{STEPS[step]}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Step 1: Category */}
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(cat.id)
                    setSelectedIssueIds([])
                    setModelId('')
                    if (serviceType === 'ON_SITE' && !cat.supports_onsite) {
                      setServiceType('DOORSTEP_PICKUP')
                    }
                  }}
                  className={cn(
                    'flex flex-col items-start rounded-xl border p-4 text-left transition-all',
                    categoryId === cat.id
                      ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200'
                      : 'border-slate-200 hover:border-slate-300',
                  )}
                >
                  <span className="font-semibold text-slate-900">{cat.name}</span>
                  <span className="mt-1 text-xs text-slate-500 line-clamp-2">{cat.description}</span>
                </button>
              ))}
            </div>
          )}

          {/* Step 2: Device Details */}
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <Label>Brand</Label>
                  {brands.find((x) => x.id === brandId) && (
                    <BrandLogo
                      slug={brands.find((x) => x.id === brandId)!.slug}
                      name={brands.find((x) => x.id === brandId)!.name}
                      logoUrl={brands.find((x) => x.id === brandId)!.logo_url}
                      size={16}
                    />
                  )}
                </div>
                <Select
                  className="mt-1.5"
                  value={brandId}
                  onChange={(e) => {
                    setBrandId(e.target.value)
                    const b = brands.find((x) => x.id === e.target.value)
                    setBrandName(b?.name ?? '')
                    setModelId('')
                  }}
                >
                  <option value="">Other / Custom brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Brand Name *</Label>
                <Input
                  className="mt-1.5"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="e.g. Apple, Samsung, Dell"
                />
              </div>
              <div>
                <Label>Model (ordered by launch date)</Label>
                <Select
                  className="mt-1.5"
                  value={modelId}
                  onChange={(e) => {
                    setModelId(e.target.value)
                    const m = models.find((x) => x.id === e.target.value)
                    if (m) setModelName(m.name)
                  }}
                >
                  <option value="">Enter model manually</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.brand_name} {m.name}
                      {m.launch_date ? ` (${m.launch_date.slice(0, 4)})` : ''}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Model Name *</Label>
                <Input
                  className="mt-1.5"
                  value={modelName}
                  onChange={(e) => {
                    setModelId('')
                    setModelName(e.target.value)
                  }}
                  placeholder="e.g. iPhone 15 Pro, XPS 13"
                />
              </div>
              {!modelId && modelValidation && !modelValidation.valid && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 sm:col-span-2">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{modelValidation.error}</span>
                  </span>
                  {modelValidation.detected_brand && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const detected = modelValidation.detected_brand!
                        const match = brands.find((b) => b.slug === detected.slug)
                        setBrandId(match?.id ?? '')
                        setBrandName(match?.name ?? detected.name)
                        setModelValidation(null)
                      }}
                    >
                      Switch to {modelValidation.detected_brand.name}
                    </Button>
                  )}
                </div>
              )}
              <div>
                <Label>Approximate Device Age (optional)</Label>
                <Input
                  className="mt-1.5"
                  value={approximateAge}
                  onChange={(e) => setApproximateAge(e.target.value)}
                  placeholder="e.g. 1.5 years"
                />
              </div>
              <div>
                <Label>Warranty Status</Label>
                <Select
                  className="mt-1.5"
                  value={warrantyStatus}
                  onChange={(e) => setWarrantyStatus(e.target.value)}
                >
                  <option value="UNKNOWN">Unknown</option>
                  <option value="IN_WARRANTY">In Warranty</option>
                  <option value="OUT_OF_WARRANTY">Out of Warranty</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label>Serial / IMEI Number (optional — only if needed)</Label>
                <Input
                  className="mt-1.5"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="Optional serial number"
                />
              </div>
            </div>
          )}

          {/* Step 3: Describe Problem */}
          {step === 2 && (
            <div className="space-y-4">
              {selectedCategory && selectedCategory.suggested_issues.length > 0 && (
                <div>
                  <Label>Suggested Issues for {selectedCategory.name}</Label>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {selectedCategory.suggested_issues.map((issue) => {
                      const active = selectedIssueIds.includes(issue.id)
                      return (
                        <button
                          key={issue.id}
                          type="button"
                          onClick={() =>
                            setSelectedIssueIds((prev) =>
                              active ? prev.filter((x) => x !== issue.id) : [...prev, issue.id],
                            )
                          }
                          className={cn(
                            'flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm',
                            active
                              ? 'border-blue-600 bg-blue-50 text-blue-800'
                              : 'border-slate-200 hover:bg-slate-50',
                          )}
                        >
                          <span className="flex items-center gap-2">
                            {active && <Check className="h-4 w-4 text-blue-600" />}
                            {issue.title}
                          </span>
                          {issue.estimated_starting_price && (
                            <span className="text-xs text-slate-500">
                              ~{formatCurrency(issue.estimated_starting_price)}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div>
                <Label>Detailed Issue Description *</Label>
                <Textarea
                  className="mt-1.5"
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="Explain when the issue started, any physical/liquid damage, or error messages..."
                />
              </div>
            </div>
          )}

          {/* Step 4: Upload Images */}
          {step === 3 && (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center hover:border-blue-500">
                <Upload className="h-8 w-8 text-slate-400" />
                <span className="mt-2 text-sm font-medium text-slate-700">
                  Upload photos of device condition or damage (JPEG, PNG, WebP · max 5 MB each)
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Stored privately — only accessible to you and your assigned technician.
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFilesSelected}
                  className="hidden"
                />
              </label>

              {fileError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  {fileError}
                </div>
              )}

              {files.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {files.map((file, i) => (
                    <div key={`${file.name}-${i}`} className="relative rounded-lg border bg-white p-2">
                      <p className="truncate text-xs font-medium text-slate-800">{file.name}</p>
                      <p className="text-[11px] text-slate-500">{Math.round(file.size / 1024)} KB</p>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute right-1.5 top-1.5 rounded bg-slate-100 p-0.5 text-slate-600 hover:bg-red-100 hover:text-red-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Step 5: Service Type */}
          {step === 4 && (
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  type: 'DOORSTEP_PICKUP' as ServiceType,
                  title: 'Doorstep Pickup & Delivery',
                  desc: 'Insured pickup from your saved address and delivery after repair.',
                  enabled: true,
                },
                {
                  type: 'WALK_IN' as ServiceType,
                  title: 'Walk-in at Repair Centre',
                  desc: 'Drop off your device directly at our flagship service hub.',
                  enabled: true,
                },
                {
                  type: 'ON_SITE' as ServiceType,
                  title: 'On-site Technician Visit',
                  desc: 'Supported for select categories like Televisions & Desktops.',
                  enabled: Boolean(selectedCategory?.supports_onsite),
                },
              ].map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  disabled={!opt.enabled}
                  onClick={() => setServiceType(opt.type)}
                  className={cn(
                    'rounded-xl border p-4 text-left transition-all',
                    serviceType === opt.type && 'border-blue-600 bg-blue-50 ring-2 ring-blue-200',
                    !opt.enabled && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <p className="font-semibold text-slate-900">{opt.title}</p>
                  <p className="mt-1 text-xs text-slate-500">{opt.desc}</p>
                </button>
              ))}
            </div>
          )}

          {/* Step 6: Schedule & Address */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Preferred Date *</Label>
                  <Input
                    type="date"
                    className="mt-1.5"
                    min={todayDateStr}
                    max={maxBookingDateStr}
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Appointments can be booked up to 2 months in advance (until {maxBookingDateStr}).
                  </p>
                  {!dateInRange && (
                    <p className="mt-1 text-xs text-red-600">
                      Please pick a date between {todayDateStr} and {maxBookingDateStr} (max 2 months).
                    </p>
                  )}
                </div>
                <div>
                  <Label>Time Slot *</Label>
                  <Select
                    className="mt-1.5"
                    value={effectiveTimeSlotId}
                    onChange={(e) => setTimeSlotId(e.target.value)}
                  >
                    {timeSlots.map((slot) => (
                      <option key={slot.id} value={slot.id}>{slot.label}</option>
                    ))}
                  </Select>
                </div>
              </div>

              {serviceType !== 'WALK_IN' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Pickup / Service Address *</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowNewAddress((v) => !v)}
                    >
                      {showNewAddress ? 'Cancel' : '+ Add New Address'}
                    </Button>
                  </div>

                  {showNewAddress ? (
                    <div className="grid gap-3 rounded-xl border bg-slate-50 p-4 sm:grid-cols-2">
                      <Input
                        placeholder="Label (Home/Office)"
                        value={newAddr.label}
                        onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                      />
                      <Input
                        placeholder="Recipient Name"
                        value={newAddr.recipient_name}
                        onChange={(e) => setNewAddr({ ...newAddr, recipient_name: e.target.value })}
                      />
                      <Input
                        placeholder="10-digit Mobile Number"
                        inputMode="numeric"
                        maxLength={10}
                        value={newAddr.phone}
                        onChange={(e) => setNewAddr({ ...newAddr, phone: sanitizePhoneInput(e.target.value) })}
                      />
                      <Select
                        value={newAddr.postal_code}
                        onChange={(e) => {
                          const selectedArea = serviceAreas.find((a) => a.postal_code === e.target.value)
                          setNewAddr({
                            ...newAddr,
                            postal_code: e.target.value,
                            city: selectedArea ? selectedArea.city : newAddr.city,
                            state: selectedArea ? selectedArea.state : newAddr.state,
                          })
                        }}
                      >
                        <option value="">Select Serviceable Pincode...</option>
                        {serviceAreas.map((area) => (
                          <option key={area.id} value={area.postal_code}>
                            {area.postal_code} — {area.city}, {area.state}
                          </option>
                        ))}
                      </Select>
                      <div className="sm:col-span-2 space-y-1">
                        <Input
                          placeholder="Street Address Line 1 (max 250 characters)"
                          maxLength={MAX_ADDRESS_LINE_LENGTH}
                          value={newAddr.line1}
                          onChange={(e) =>
                            setNewAddr({
                              ...newAddr,
                              line1: e.target.value.slice(0, MAX_ADDRESS_LINE_LENGTH),
                            })
                          }
                        />
                        <p
                          className={`text-right text-[11px] ${
                            MAX_ADDRESS_LINE_LENGTH - newAddr.line1.length < 30
                              ? 'font-medium text-amber-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {MAX_ADDRESS_LINE_LENGTH - newAddr.line1.length} / {MAX_ADDRESS_LINE_LENGTH}{' '}
                          characters remaining
                        </p>
                      </div>
                      <Input
                        placeholder="City"
                        value={newAddr.city}
                        onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      />
                      <Input
                        placeholder="State"
                        value={newAddr.state}
                        onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                      />
                      <Button type="button" onClick={handleSaveNewAddress} className="sm:col-span-2">
                        Save Address
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        {addresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => setAddressId(addr.id)}
                            className={cn(
                              'rounded-xl border p-3.5 text-left text-sm',
                              effectiveAddressId === addr.id
                                ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200'
                                : 'border-slate-200',
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">{addr.label}</span>
                              <Badge>{addr.postal_code}</Badge>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">{addr.line1}, {addr.city}</p>
                          </button>
                        ))}
                      </div>
                      {serviceAreas.length > 0 && (
                        <p className="text-xs text-slate-500">
                          Serviceable pincodes:{' '}
                          {serviceAreas.map((a) => `${a.postal_code} (${a.city})`).join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Contact Name *</Label>
                  <Input className="mt-1.5" value={contactName} onChange={(e) => setContactName(e.target.value)} />
                  {contactName.trim().length > 0 && contactName.trim().length < 2 && (
                    <p className="mt-1 text-xs text-red-600">Enter at least 2 characters.</p>
                  )}
                </div>
                <div>
                  <Label>Contact Phone (10 digits, for WhatsApp &amp; SMS) *</Label>
                  <Input
                    className="mt-1.5"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(sanitizePhoneInput(e.target.value))}
                  />
                  {contactPhone.trim().length > 0 && !phoneValid && (
                    <p className="mt-1 text-xs text-red-600">Enter an exact 10-digit mobile number.</p>
                  )}
                </div>
                <div>
                  <Label>Contact Email (optional)</Label>
                  <Input
                    type="email"
                    className="mt-1.5"
                    placeholder="Leave blank for WhatsApp & SMS updates only"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                  />
                  {!emailValid && (
                    <p className="mt-1 text-xs text-red-600">Enter a valid email address or leave blank.</p>
                  )}
                </div>
                <div>
                  <Label>Notification Preference</Label>
                  <Select
                    className="mt-1.5"
                    value={notificationChannel}
                    onChange={(e) => setNotificationChannel(e.target.value as NotificationChannel)}
                  >
                    <option value="AUTO">Auto (Email if provided + WhatsApp &amp; SMS)</option>
                    <option value="WHATSAPP_SMS">WhatsApp &amp; SMS Only</option>
                    <option value="EMAIL_ONLY">Email Only</option>
                    <option value="ALL">All Channels (Email + WhatsApp + SMS)</option>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* Step 7: Review */}
          {step === 6 && (
            <div className="space-y-4 rounded-xl bg-slate-50 p-5 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Device</p>
                  <p className="font-semibold">
                    {selectedCategory?.name} — {brandName} {modelName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Service &amp; Schedule</p>
                  <p className="font-semibold">
                    {serviceType.replace('_', ' ')} on {scheduledDate}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Issue Description</p>
                <p className="mt-0.5 text-slate-800">{issueDescription}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Attached Photos</p>
                <p className="font-medium">{files.length} image(s) queued for private upload</p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>

            {step < STEPS.length - 1 ? (
              <Button
                type="button"
                disabled={!canProceed()}
                onClick={() => setStep((s) => s + 1)}
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" disabled={submitting} onClick={handleSubmit}>
                {submitting ? 'Submitting...' : 'Submit Repair Request'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
