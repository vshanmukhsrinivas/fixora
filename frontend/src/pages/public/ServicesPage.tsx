import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Cpu,
  Flame,
  Gamepad2,
  HelpCircle,
  Laptop,
  MapPin,
  Monitor,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Tv,
  Watch,
  Waves,
} from 'lucide-react'
import { catalogApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { Input, Label, Select } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { cn, formatCurrency } from '@/lib/utils'
import { isValidPincode } from '@/lib/validation'
import type {
  DeviceConditionInput,
  RepairEstimateResponse,
  TriageAnswer,
  TriageResponse,
  ValidateModelResponse,
} from '@/types/api'

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  smartphone: Smartphone,
  laptop: Laptop,
  tablet: Tablet,
  monitor: Monitor,
  watch: Watch,
  'gamepad-2': Gamepad2,
  tv: Tv,
  flame: Flame,
  waves: Waves,
  cpu: Cpu,
}

export const BOOKING_PREFILL_KEY = 'fixora_booking_prefill'

export function ServicesPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { toast } = useToast()

  // Coverage checker
  const [postalCode, setPostalCode] = useState('')
  const [coverageMsg, setCoverageMsg] = useState<string | null>(null)

  // Step 1 -> 2 -> 3 -> 4 -> Condition & Estimate
  const [categoryId, setCategoryId] = useState(searchParams.get('category') ?? '')
  const [brandId, setBrandId] = useState('')
  const [customBrandName, setCustomBrandName] = useState('')
  const [useCustomBrand, setUseCustomBrand] = useState(false)

  const [modelId, setModelId] = useState('')
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false)
  const [modelSearch, setModelSearch] = useState('')
  const [customModelName, setCustomModelName] = useState('')
  const [useCustomModel, setUseCustomModel] = useState(false)
  const [modelValidation, setModelValidation] = useState<ValidateModelResponse | null>(null)

  // Issue or Triage
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null)
  const [issueMode, setIssueMode] = useState<'PICK' | 'OTHER_TRIAGE' | 'CONDITION_ESTIMATE'>('PICK')

  // Adaptive triage state (when "Other" is chosen)
  const [triageAnswers, setTriageAnswers] = useState<TriageAnswer[]>([])
  const [triageState, setTriageState] = useState<TriageResponse | null>(null)
  const [triageLoading, setTriageLoading] = useState(false)

  // Device condition inputs (no hardcoded estimate!)
  const [condition, setCondition] = useState<DeviceConditionInput>({
    powers_on: true,
    physical_damage: 'NONE',
    liquid_exposure: false,
    severity: 'MODERATE',
    age_years: 1,
  })
  const [estimate, setEstimate] = useState<RepairEstimateResponse | null>(null)
  const [estimating, setEstimating] = useState(false)
  const estimateRequestSeq = useRef(0)
  const skipConditionEffectRef = useRef(false)

  const { data: categories = [], isLoading: catLoading } = useQuery({
    queryKey: ['public-categories'],
    queryFn: catalogApi.listCategories,
  })

  const { data: serviceAreas = [] } = useQuery({
    queryKey: ['public-service-areas'],
    queryFn: catalogApi.listServiceAreas,
  })

  const { data: brands = [], isLoading: brandsLoading } = useQuery({
    queryKey: ['category-brands', categoryId],
    queryFn: () => catalogApi.listBrands(categoryId),
    enabled: Boolean(categoryId),
  })

  const { data: rawModels = [], isLoading: modelsLoading } = useQuery({
    queryKey: ['category-brand-models', categoryId, brandId],
    queryFn: () => catalogApi.listModels({ category: categoryId, brand: brandId }),
    enabled: Boolean(categoryId && brandId && !useCustomBrand),
  })

  // Ensure models are sorted newest launch_date first and optionally filtered by search
  const models = useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    const filtered = q
      ? rawModels.filter((m) => m.name.toLowerCase().includes(q))
      : rawModels
    return [...filtered].sort((a, b) => {
      if (a.launch_date && b.launch_date) return b.launch_date.localeCompare(a.launch_date)
      if (a.launch_date) return -1
      if (b.launch_date) return 1
      return a.name.localeCompare(b.name)
    })
  }, [rawModels, modelSearch])

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId),
    [categories, categoryId],
  )
  const selectedBrand = useMemo(() => brands.find((b) => b.id === brandId), [brands, brandId])
  const selectedModel = useMemo(() => models.find((m) => m.id === modelId), [models, modelId])
  const selectedIssue = useMemo(
    () => selectedCategory?.suggested_issues.find((i) => i.id === selectedIssueId) ?? null,
    [selectedCategory, selectedIssueId],
  )

  // Validate manual model input against backend brand/category rules
  useEffect(() => {
    if (!categoryId || !useCustomModel || customModelName.trim().length === 0) {
      setModelValidation(null)
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await catalogApi.validateModel({
          category_id: categoryId,
          brand_id: useCustomBrand ? null : brandId || null,
          brand_name: useCustomBrand ? customBrandName : selectedBrand?.name ?? '',
          model_name: customModelName.trim(),
        })
        setModelValidation(res)
      } catch {
        setModelValidation(null)
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [categoryId, brandId, useCustomBrand, customBrandName, useCustomModel, customModelName, selectedBrand])

  const manualModelValid =
    useCustomModel &&
    customModelName.trim().length >= 2 &&
    modelValidation?.valid !== false

  const devicePicked =
    Boolean(categoryId) &&
    ((Boolean(brandId) && (Boolean(modelId) || manualModelValid)) ||
      (useCustomBrand && customBrandName.trim().length > 0 && manualModelValid))

  // Reset downstream state when category changes
  const handleSelectCategory = (id: string) => {
    setCategoryId(id)
    setBrandId('')
    setCustomBrandName('')
    setUseCustomBrand(false)
    setModelId('')
    setCustomModelName('')
    setUseCustomModel(false)
    setSelectedIssueId(null)
    setIssueMode('PICK')
    setTriageAnswers([])
    setTriageState(null)
    setEstimate(null)
  }

  const handleSelectBrand = (id: string) => {
    setBrandId(id)
    setUseCustomBrand(false)
    setModelId('')
    setModelSearch('')
    setModelDropdownOpen(true)
    setCustomModelName('')
    setUseCustomModel(false)
    setModelValidation(null)
    setSelectedIssueId(null)
    setIssueMode('PICK')
    setTriageAnswers([])
    setTriageState(null)
    setEstimate(null)
  }

  const handleSelectModel = (id: string) => {
    setModelId(id)
    setModelDropdownOpen(false)
    setModelSearch('')
    setUseCustomModel(false)
    setModelValidation(null)
    setSelectedIssueId(null)
    setIssueMode('PICK')
    setTriageAnswers([])
    setTriageState(null)
    setEstimate(null)
  }

  const runEstimate = async (issueIdToUse: string | null, cond: DeviceConditionInput) => {
    if (!categoryId) return
    const reqId = ++estimateRequestSeq.current
    setEstimating(true)
    try {
      const res = await catalogApi.estimate({
        category_id: categoryId,
        device_model_id: modelId || null,
        issue_id: issueIdToUse,
        condition: cond,
      })
      if (reqId === estimateRequestSeq.current) {
        setEstimate(res)
      }
    } catch (err) {
      if (reqId === estimateRequestSeq.current) {
        toast({
          title: 'Could not calculate estimate',
          description: extractApiErrorMessage(err),
          variant: 'error',
        })
      }
    } finally {
      if (reqId === estimateRequestSeq.current) {
        setEstimating(false)
      }
    }
  }

  // When user picks a frequently faced issue
  const handlePickFrequentIssue = (issueId: string) => {
    setSelectedIssueId(issueId)
    setTriageState(null)
    setIssueMode('CONDITION_ESTIMATE')
    void runEstimate(issueId, condition)
  }

  // When user chooses "Other" -> start adaptive minimal questions
  const handleStartTriage = async () => {
    if (!categoryId) return
    setSelectedIssueId(null)
    setEstimate(null)
    setTriageAnswers([])
    setIssueMode('OTHER_TRIAGE')
    setTriageLoading(true)
    try {
      const res = await catalogApi.triage({ category_id: categoryId, answers: [] })
      setTriageState(res)
    } catch (err) {
      toast({ title: 'Diagnostic error', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setTriageLoading(false)
    }
  }

  const handleAnswerTriage = async (questionId: string, answer: string) => {
    if (!categoryId) return
    const nextAnswers = [...triageAnswers, { question_id: questionId, answer }]
    setTriageAnswers(nextAnswers)
    setTriageLoading(true)
    try {
      const res = await catalogApi.triage({ category_id: categoryId, answers: nextAnswers })
      setTriageState(res)
      if (res.status === 'RESOLVED') {
        const matchedId = res.matched_issue?.id ?? null
        setSelectedIssueId(matchedId)
        const nextCond: DeviceConditionInput = {
          ...condition,
          ...(res.recommended_condition_defaults ?? {}),
        }
        skipConditionEffectRef.current = true
        setCondition(nextCond)
        setIssueMode('CONDITION_ESTIMATE')
        await runEstimate(matchedId, nextCond)
      }
    } catch (err) {
      toast({ title: 'Diagnostic error', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setTriageLoading(false)
    }
  }

  // Debounced live recalculation whenever condition changes — keeps existing card mounted (zero flicker)
  useEffect(() => {
    if (issueMode !== 'CONDITION_ESTIMATE' || !categoryId) return
    if (skipConditionEffectRef.current) {
      skipConditionEffectRef.current = false
      return
    }
    const timer = setTimeout(() => {
      void runEstimate(selectedIssueId, condition)
    }, 150)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [condition])

  const handleCheckCoverage = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = postalCode.trim()
    if (!isValidPincode(trimmed)) {
      setCoverageMsg('Please enter a valid 6-digit pincode (e.g. 560001).')
      return
    }
    try {
      const res = await catalogApi.checkCoverage(trimmed)
      if (res.covered && res.area) {
        setCoverageMsg(
          `Covered in ${res.area.city}, ${res.area.state} (${
            res.area.is_doorstep_supported ? 'Doorstep Pickup available' : 'Walk-in available'
          }).`,
        )
      } else {
        setCoverageMsg(
          `Pincode ${trimmed} is not covered for doorstep pickup yet (Walk-in still supported). See active Fixora pincodes below.`,
        )
      }
    } catch (err) {
      setCoverageMsg(extractApiErrorMessage(err, 'Unable to check coverage right now.'))
    }
  }

  const handleProceedToBooking = () => {
    const resolvedBrandName = useCustomBrand ? customBrandName.trim() : selectedBrand?.name ?? ''
    const resolvedModelName = useCustomModel ? customModelName.trim() : selectedModel?.name ?? ''
    const summaryParts = [
      `Issue: ${estimate?.issue_title ?? selectedIssue?.title ?? 'Diagnostic check'}`,
      `Powers on: ${condition.powers_on ? 'Yes' : 'No'}`,
      `Physical condition: ${condition.physical_damage}`,
      `Liquid exposure: ${condition.liquid_exposure ? 'Yes' : 'No'}`,
      `Severity: ${condition.severity}`,
      `Approx age: ${condition.age_years} yr(s)`,
    ]
    if (triageState?.reasoning) {
      summaryParts.push(`Diagnostic assistant notes: ${triageState.reasoning}`)
    }
    if (estimate) {
      summaryParts.push(
        `Pre-inspection estimate: ${formatCurrency(estimate.estimated_min)} – ${formatCurrency(estimate.estimated_max)}`,
      )
    }

    const prefill = {
      categoryId,
      brandId: useCustomBrand ? '' : brandId,
      brandName: resolvedBrandName,
      modelId: useCustomModel ? '' : modelId,
      modelName: resolvedModelName,
      approximateAge: `${condition.age_years} year(s)`,
      suggestedIssueIds: selectedIssueId ? [selectedIssueId] : [],
      issueDescription: summaryParts.join(' | '),
      serviceType: estimate?.recommended_service_type ?? 'DOORSTEP_PICKUP',
    }
    sessionStorage.setItem(BOOKING_PREFILL_KEY, JSON.stringify(prefill))
    navigate('/customer/book', { state: prefill })
  }

  const resetAll = () => {
    handleSelectCategory('')
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header + Coverage Checker */}
      <div className="fixora-banner flex flex-col justify-between gap-6 rounded-2xl p-7 md:flex-row md:items-center">
        <div>
          <Badge variant="info" className="mb-2">
            Smart Diagnostic &amp; Condition-Based Estimator
          </Badge>
          <h1 className="text-2xl font-bold sm:text-3xl">Find Your Device &amp; Calculate Estimate</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Select your device type, brand, and model. Pick a common issue or let our assistant
            narrow down the fault in a few quick questions — no static guesswork.
          </p>
        </div>

        <form onSubmit={handleCheckCoverage} className="flex w-full max-w-md flex-col gap-2">
          <div className="flex gap-2">
            <Input
              placeholder="Check 6-digit pincode (e.g. 560001)"
              maxLength={6}
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
            />
            <Button type="submit" className="shrink-0">
              <MapPin className="h-4 w-4" /> Check
            </Button>
          </div>
          {coverageMsg && <p className="text-xs font-medium text-primary">{coverageMsg}</p>}
          {serviceAreas.length > 0 && (
            <div className="pt-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                All Fixora Serviceable Pincodes:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {serviceAreas.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => {
                      setPostalCode(area.postal_code)
                      setCoverageMsg(
                        `Covered in ${area.city}, ${area.state} (${
                          area.is_doorstep_supported ? 'Doorstep Pickup' : 'Walk-in'
                        }${area.is_onsite_supported ? ' & On-site' : ''}).`,
                      )
                    }}
                    className="rounded-md border border-border bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
                  >
                    {area.postal_code} · {area.city}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Breadcrumb Summary Bar */}
      {categoryId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">{selectedCategory?.name}</Badge>
            {(selectedBrand || customBrandName) && (
              <>
                <span className="text-slate-400">→</span>
                <Badge variant="neutral" className="gap-1.5">
                  {selectedBrand && (
                    <BrandLogo
                      slug={selectedBrand.slug}
                      name={selectedBrand.name}
                      logoUrl={selectedBrand.logo_url}
                      size={14}
                    />
                  )}
                  {useCustomBrand ? customBrandName : selectedBrand?.name}
                </Badge>
              </>
            )}
            {(selectedModel || customModelName) && (
              <>
                <span className="text-slate-400">→</span>
                <Badge variant="neutral">
                  {useCustomModel ? customModelName : selectedModel?.name}
                </Badge>
              </>
            )}
            {(selectedIssue || triageState?.matched_issue) && (
              <>
                <span className="text-slate-400">→</span>
                <Badge variant="success">
                  {selectedIssue?.title ?? triageState?.matched_issue?.title}
                </Badge>
              </>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={resetAll}>
            <RotateCcw className="h-3.5 w-3.5" /> Start Over
          </Button>
        </div>
      )}

      {/* STEP 1: Choose Device Type (Category) */}
      <Card>
        <CardHeader>
          <CardTitle>1. Select Device Type</CardTitle>
          <CardDescription>Choose the gadget or appliance that needs service.</CardDescription>
        </CardHeader>
        <CardContent>
          {catLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {categories.map((cat) => {
                const Icon = ICON_MAP[cat.icon_name] ?? Cpu
                const active = cat.id === categoryId
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={cn(
                      'flex flex-col items-start rounded-xl border p-4 text-left transition-all',
                      active
                        ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                    )}
                  >
                    <Icon className={cn('h-5 w-5', active ? 'text-blue-600' : 'text-slate-600')} />
                    <span className="mt-2.5 text-sm font-semibold text-slate-900">{cat.name}</span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      {cat.supports_onsite ? 'On-site & Centre' : 'Pickup & Walk-in'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* STEP 2: Select Brand (filtered by Category) */}
      {categoryId && (
        <Card>
          <CardHeader>
            <CardTitle>2. Select {selectedCategory?.name} Brand</CardTitle>
            <CardDescription>Showing manufacturers supported for {selectedCategory?.name}.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {brandsLoading ? (
              <Skeleton className="h-16" />
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSelectBrand(b.id)}
                    className={cn(
                      'inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all',
                      brandId === b.id && !useCustomBrand
                        ? 'border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-100'
                        : 'border-border bg-card text-foreground hover:border-blue-400/60 hover:bg-secondary/60',
                    )}
                  >
                    <BrandLogo slug={b.slug} name={b.name} logoUrl={b.logo_url} size={20} />
                    <span>{b.name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomBrand(true)
                    setUseCustomModel(true)
                    setBrandId('')
                    setModelId('')
                    setEstimate(null)
                  }}
                  className={cn(
                    'rounded-lg border border-dashed px-4 py-2 text-sm font-medium transition-all',
                    useCustomBrand
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-300 text-slate-600 hover:bg-slate-50',
                  )}
                >
                  Other Brand
                </button>
              </div>
            )}

            {useCustomBrand && (
              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <Label>Enter Brand Name</Label>
                  <Input
                    className="mt-1.5 bg-white"
                    placeholder="e.g. Motorola, Asus, Haier"
                    value={customBrandName}
                    onChange={(e) => setCustomBrandName(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Enter Model Name</Label>
                  <Input
                    className="mt-1.5 bg-white"
                    placeholder="e.g. Edge 50 Pro, ROG Strix"
                    value={customModelName}
                    onChange={(e) => setCustomModelName(e.target.value)}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 3: Scrollable Launch-Ordered Model Dropdown for Brand & Category */}
      {categoryId && brandId && !useCustomBrand && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              {selectedBrand && (
                <BrandLogo
                  slug={selectedBrand.slug}
                  name={selectedBrand.name}
                  logoUrl={selectedBrand.logo_url}
                  size={24}
                />
              )}
              <div>
                <CardTitle>3. Select {selectedBrand?.name} Model</CardTitle>
                <CardDescription>
                  Ordered by launch date (newest first) — scroll and pick your exact {selectedCategory?.name} model
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {modelsLoading ? (
              <Skeleton className="h-14" />
            ) : (
              <div className="space-y-3">
                <div className="relative max-w-xl">
                  <button
                    type="button"
                    aria-expanded={modelDropdownOpen}
                    aria-haspopup="listbox"
                    onClick={() => setModelDropdownOpen((open) => !open)}
                    className="flex h-12 w-full items-center justify-between rounded-xl border border-input bg-card px-4 text-left text-sm font-medium text-foreground shadow-sm transition-colors hover:border-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {selectedModel ? (
                        <>
                          <span>{selectedModel.name}</span>
                          {selectedModel.launch_date && (
                            <span className="text-xs text-muted-foreground">
                              (Launched{' '}
                              {new Date(selectedModel.launch_date).toLocaleDateString(undefined, {
                                month: 'short',
                                year: 'numeric',
                              })}
                              )
                            </span>
                          )}
                        </>
                      ) : useCustomModel ? (
                        <span>Other / Enter model manually</span>
                      ) : (
                        <span className="text-muted-foreground">
                          Choose {selectedBrand?.name} {selectedCategory?.name} model...
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
                        modelDropdownOpen && 'rotate-180',
                      )}
                    />
                  </button>

                  {modelDropdownOpen && (
                    <div
                      role="listbox"
                      aria-label={`${selectedBrand?.name} models ordered by launch date`}
                      className="mt-2 rounded-xl border border-border bg-card p-1.5 shadow-lg"
                    >
                      <div className="relative mb-1.5 border-b border-border pb-1.5">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          className="h-9 pl-9"
                          placeholder={`Search ${selectedBrand?.name} models...`}
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                        />
                      </div>

                      <div className="max-h-60 overflow-y-auto">
                        {models.length === 0 ? (
                          <p className="px-3 py-3 text-xs text-muted-foreground">
                            No matching models found. Choose “My model isn’t listed” below.
                          </p>
                        ) : (
                          models.map((m) => {
                            const active = modelId === m.id && !useCustomModel
                            const launchLabel = m.launch_date
                              ? new Date(m.launch_date).toLocaleDateString(undefined, {
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : null
                            return (
                              <button
                                key={m.id}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onClick={() => handleSelectModel(m.id)}
                                className={cn(
                                  'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                                  active
                                    ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-200'
                                    : 'text-foreground hover:bg-accent',
                                )}
                              >
                                <span className="flex items-center gap-2">
                                  {active && <Check className="h-4 w-4 text-blue-600" />}
                                  <span>{m.name}</span>
                                </span>
                                <span className="flex items-center gap-2">
                                  {launchLabel && (
                                    <span className="text-xs text-muted-foreground">{launchLabel}</span>
                                  )}
                                  {Number(m.tier_multiplier) > 1.15 && (
                                    <Badge variant="neutral">Flagship</Badge>
                                  )}
                                </span>
                              </button>
                            )
                          })
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setUseCustomModel(true)
                          setModelId('')
                          setModelDropdownOpen(false)
                          setEstimate(null)
                        }}
                        className="mt-1 flex w-full items-center justify-between rounded-lg border-t border-border px-3 py-2.5 text-left text-sm font-medium text-blue-600 hover:bg-accent"
                      >
                        My model isn’t listed (enter manually)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {useCustomModel && (
              <div className="max-w-xl space-y-3">
                <div>
                  <Label>Model Name</Label>
                  <Input
                    className="mt-1.5"
                    placeholder={`Enter your ${selectedBrand?.name ?? ''} model name`}
                    value={customModelName}
                    onChange={(e) => setCustomModelName(e.target.value)}
                  />
                </div>

                {modelValidation && !modelValidation.valid && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
                    <span className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <span>{modelValidation.error}</span>
                    </span>
                    {modelValidation.detected_brand && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const targetSlug = modelValidation.detected_brand!.slug
                          const matched = brands.find((b) => b.slug === targetSlug)
                          if (matched) {
                            setBrandId(matched.id)
                            setUseCustomBrand(false)
                            setModelValidation(null)
                            setModelDropdownOpen(true)
                          } else {
                            setUseCustomBrand(true)
                            setBrandId('')
                            setCustomBrandName(modelValidation.detected_brand!.name)
                            setModelValidation(null)
                          }
                        }}
                      >
                        Switch brand to {modelValidation.detected_brand.name}
                      </Button>
                    )}
                  </div>
                )}

                {modelValidation?.valid && modelValidation.suggestions.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                    <p className="font-semibold">Did you mean one of these catalog models?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {modelValidation.suggestions.map((s) => (
                        <Button
                          key={s.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleSelectModel(s.id)}
                        >
                          Use {selectedBrand?.name} {s.name}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 4: Frequently Faced Issues OR "Other" Adaptive Triage */}
      {devicePicked && selectedCategory && (
        <Card>
          <CardHeader>
            <CardTitle>
              4. What issue are you facing with your{' '}
              {useCustomBrand ? customBrandName : selectedBrand?.name}{' '}
              {useCustomModel ? customModelName : selectedModel?.name}?
            </CardTitle>
            <CardDescription>
              Pick a common issue to calculate an instant condition-based estimate, or choose{' '}
              <strong>Other</strong> to let our diagnostic assistant narrow it down.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {selectedCategory.suggested_issues.map((issue) => {
                const active = selectedIssueId === issue.id && issueMode === 'CONDITION_ESTIMATE'
                return (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => handlePickFrequentIssue(issue.id)}
                    className={cn(
                      'flex items-center justify-between rounded-xl border p-4 text-left transition-all',
                      active
                        ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                    )}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{issue.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Select to calculate estimate from device condition
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                )
              })}

              {/* "Other" option triggering minimal adaptive questioning */}
              <button
                type="button"
                onClick={handleStartTriage}
                className={cn(
                  'flex items-center justify-between rounded-xl border-2 border-dashed p-4 text-left transition-all',
                  issueMode === 'OTHER_TRIAGE'
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-blue-300 bg-blue-50/40 hover:bg-blue-50',
                )}
              >
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-blue-800">
                    <HelpCircle className="h-4 w-4" /> Other / Not sure what’s wrong
                  </p>
                  <p className="mt-0.5 text-xs text-blue-700">
                    Answer 2–4 quick questions so we can figure out the issue &amp; estimate
                  </p>
                </div>
                <Sparkles className="h-4 w-4 shrink-0 text-blue-600" />
              </button>
            </div>

            {/* Adaptive Triage Question Box */}
            {issueMode === 'OTHER_TRIAGE' && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-6">
                {triageLoading && !triageState?.question ? (
                  <Skeleton className="h-24" />
                ) : triageState?.status === 'IN_PROGRESS' && triageState.question ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <Badge variant="info">
                        Diagnostic Question {triageState.step_number} of ~
                        {triageState.estimated_max_steps}
                      </Badge>
                      {triageAnswers.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={handleStartTriage}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" /> Restart Questions
                        </Button>
                      )}
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        {triageState.question.prompt}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">{triageState.question.help_text}</p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {triageState.question.options.map((opt) => (
                        <Button
                          key={opt.value}
                          type="button"
                          variant="outline"
                          disabled={triageLoading}
                          onClick={() => handleAnswerTriage(triageState.question!.id, opt.value)}
                          className="border-slate-300 bg-white hover:border-blue-500 hover:bg-blue-50"
                        >
                          {opt.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 5: Device Condition Inputs + Calculated Estimate + Booking Assistance */}
      {devicePicked && issueMode === 'CONDITION_ESTIMATE' && (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Condition Inputs */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calculator className="h-5 w-5 text-blue-600" /> Device Condition
              </CardTitle>
              <CardDescription>
                Adjust based on your device’s current state to recalculate the estimate live.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {triageState?.reasoning && (
                <div className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-900">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Identified Issue: {triageState.matched_issue?.title}
                  </p>
                  <p className="mt-1">{triageState.reasoning}</p>
                </div>
              )}

              <div>
                <Label>Does the device power on?</Label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {[
                    { val: true, label: 'Yes, powers on' },
                    { val: false, label: 'No power' },
                  ].map((o) => (
                    <button
                      key={String(o.val)}
                      type="button"
                      onClick={() => setCondition((c) => ({ ...c, powers_on: o.val }))}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-xs font-medium',
                        condition.powers_on === o.val
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200',
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label>Physical / Body Damage</Label>
                <Select
                  className="mt-1.5"
                  value={condition.physical_damage}
                  onChange={(e) =>
                    setCondition((c) => ({
                      ...c,
                      physical_damage: e.target.value as DeviceConditionInput['physical_damage'],
                    }))
                  }
                >
                  <option value="NONE">None — clean body / frame</option>
                  <option value="MINOR">Minor scratches or hairline crack</option>
                  <option value="SEVERE">Severe impact / bent frame / shattered</option>
                </Select>
              </div>

              <div>
                <Label>Any water or liquid spill?</Label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {[
                    { val: false, label: 'No liquid contact' },
                    { val: true, label: 'Yes, liquid exposure' },
                  ].map((o) => (
                    <button
                      key={String(o.val)}
                      type="button"
                      onClick={() => setCondition((c) => ({ ...c, liquid_exposure: o.val }))}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-xs font-medium',
                        condition.liquid_exposure === o.val
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200',
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Issue Severity</Label>
                  <Select
                    className="mt-1.5"
                    value={condition.severity}
                    onChange={(e) =>
                      setCondition((c) => ({
                        ...c,
                        severity: e.target.value as DeviceConditionInput['severity'],
                      }))
                    }
                  >
                    <option value="LOW">Minor / Intermittent</option>
                    <option value="MODERATE">Moderate</option>
                    <option value="HIGH">Severe / Unusable</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="device-age-input">Device Age (0–10 yrs)</Label>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Decrease device age"
                      disabled={condition.age_years <= 0}
                      onClick={() =>
                        setCondition((c) => ({ ...c, age_years: Math.max(0, c.age_years - 1) }))
                      }
                    >
                      -
                    </Button>
                    <Input
                      id="device-age-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      className="text-center font-semibold"
                      value={String(condition.age_years)}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '')
                        if (digits === '') {
                          setCondition((c) => ({ ...c, age_years: 0 }))
                          return
                        }
                        const clamped = Math.min(10, Math.max(0, Number.parseInt(digits, 10)))
                        setCondition((c) => ({ ...c, age_years: clamped }))
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Increase device age"
                      disabled={condition.age_years >= 10}
                      onClick={() =>
                        setCondition((c) => ({ ...c, age_years: Math.min(10, c.age_years + 1) }))
                      }
                    >
                      +
                    </Button>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">Maximum 10 years allowed.</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Calculated Estimate & Booking Assistance */}
          <Card className="lg:col-span-3">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Calculated Repair Estimate &amp; Booking Assistance</CardTitle>
                {estimating && estimate && (
                  <Badge variant="info" className="animate-pulse">
                    Updating...
                  </Badge>
                )}
              </div>
              <CardDescription>
                Dynamically computed from your {estimate?.device_name ?? selectedCategory?.name} model,
                issue, and reported condition.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {!estimate ? (
                <Skeleton className="h-44" />
              ) : (
                <div className={cn('space-y-5 transition-opacity duration-150', estimating && 'opacity-75')}>
                  <div className="fixora-estimate-box rounded-xl p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Estimated Repair Range ({estimate.issue_title})
                    </p>
                    <p className="mt-1 text-3xl font-extrabold">
                      {formatCurrency(estimate.estimated_min)} – {formatCurrency(estimate.estimated_max)}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Parts Est: {formatCurrency(estimate.parts_estimate)} · Labour Est:{' '}
                      {formatCurrency(estimate.labour_estimate)} · Condition Adj:{' '}
                      {formatCurrency(estimate.condition_adjustment)}
                    </p>
                  </div>

                  {estimate.factors_applied.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase text-slate-500">
                        Condition &amp; Model Factors Applied
                      </p>
                      {estimate.factors_applied.map((f, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="text-slate-700">{f.label}</span>
                          <span className="font-semibold text-slate-900">{f.impact}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-900">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <span>{estimate.disclaimer}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
                    <div className="text-xs text-slate-600">
                      Recommended service:{' '}
                      <strong className="text-slate-900">
                        {estimate.recommended_service_type.replace('_', ' ')}
                      </strong>
                    </div>
                    <Button size="lg" onClick={handleProceedToBooking}>
                      Proceed to Book Repair <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
