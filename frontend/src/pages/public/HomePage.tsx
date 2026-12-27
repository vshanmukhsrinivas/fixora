import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Flame,
  Gamepad2,
  Laptop,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Tablet,
  Truck,
  Tv,
  Watch,
  Waves,
  Wrench,
} from 'lucide-react'
import { catalogApi, feedbackApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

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

const FAQS = [
  {
    q: 'Do I have to pay before my device is diagnosed?',
    a: 'No. After submitting your booking, a certified technician inspects your device and sends an itemized diagnosis and quotation. Repair work only begins after you explicitly approve the quotation.',
  },
  {
    q: 'What if the repair cost changes during work?',
    a: 'If additional faults or parts are discovered, the technician issues a revised quotation version. We lock repair progress until you approve the updated estimate.',
  },
  {
    q: 'Can I choose between doorstep pickup and walk-in service?',
    a: 'Yes! During booking you can select doorstep pickup & delivery, walk-in at a service centre, or on-site repair for eligible categories like Televisions and Desktops.',
  },
  {
    q: 'How are online payments secured?',
    a: 'All payments are verified server-side using Razorpay cryptographic HMAC-SHA256 signatures before an invoice is generated.',
  },
]

export function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const { data: categories = [] } = useQuery({
    queryKey: ['public-categories'],
    queryFn: catalogApi.listCategories,
  })

  const { data: reviews = [] } = useQuery({
    queryKey: ['public-reviews'],
    queryFn: feedbackApi.listPublicReviews,
    refetchInterval: 15_000,
  })

  const popularIssues = categories
    .flatMap((c) => c.suggested_issues.filter((i) => i.is_popular))
    .slice(0, 6)

  return (
    <div>
      {/* Hero */}
      <section className="fixora-hero relative overflow-hidden py-16 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <Badge variant="info" className="mb-4">
              Transparent, Approval-First Electronics Repair
            </Badge>
            <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              Device repairs with <span className="text-primary">zero guesswork</span>.
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
              Check your exact repair cost in 2 clicks, pick a slot, and approve the itemized
              quotation before any technician starts work. Beginner-friendly from start to finish.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/services">
                <Button size="lg">
                  Instant Price &amp; Diagnosis
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/customer/book">
                <Button size="lg" variant="outline">
                  Book a Repair
                </Button>
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-6 text-xs text-muted-foreground sm:text-sm">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Quotation Approval Gate
              </span>
              <span className="flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-primary" /> Nearest Technician Auto-Match
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-amber-500" /> Real-Time Status Timeline
              </span>
            </div>
          </div>

          <div className="fixora-hero-subcard rounded-2xl p-6 backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              How Fixora Works — Simple &amp; Guided
            </p>
            <div className="mt-4 space-y-3">
              {[
                ['1. Guided Booking', 'Pick device, describe fault, upload optional photos'],
                ['2. Nearest Tech + Supervisor', 'Auto-assigned engineer inspects & documents faults'],
                ['3. Itemized Quotation', 'Parts, labour & taxes shown upfront — approve or reject'],
                ['4. Repair & Quality Check', 'Tracked milestones, verified payment & GST invoice'],
              ].map(([title, desc]) => (
                <div key={title} className="fixora-hero-step flex items-start gap-3 rounded-xl p-3.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-xs text-muted-foreground">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Supported Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Supported Device Categories
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Specialist repairs across personal computing, mobile devices, and home electronics.
            </p>
          </div>
          <Link to="/services" className="text-sm font-semibold text-blue-600 hover:underline">
            View full service catalogue →
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(categories.length > 0
            ? categories
            : [
                { id: '1', name: 'Smartphone', icon_name: 'smartphone', description: 'Screens, batteries, charging ports & water damage.', supports_onsite: false },
                { id: '2', name: 'Laptop', icon_name: 'laptop', description: 'Displays, keyboards, thermal care & motherboard repairs.', supports_onsite: false },
                { id: '3', name: 'Tablet', icon_name: 'tablet', description: 'Digitizers, batteries & charging circuits.', supports_onsite: false },
                { id: '4', name: 'Desktop / CPU', icon_name: 'monitor', description: 'PSU, GPU/RAM upgrades & OS recovery.', supports_onsite: true },
                { id: '5', name: 'Smartwatch', icon_name: 'watch', description: 'OLED glass repair & battery replacement.', supports_onsite: false },
                { id: '6', name: 'Microwave / Oven', icon_name: 'flame', description: 'Magnetron, heating coil & keypad repairs.', supports_onsite: true },
                { id: '7', name: 'Washing Machine', icon_name: 'waves', description: 'Drain pump, drum bearings & PCB repairs.', supports_onsite: true },
                { id: '8', name: 'Television', icon_name: 'tv', description: 'Backlight strips, T-Con & power board repairs.', supports_onsite: true },
              ]
          ).map((cat) => {
            const Icon = ICON_MAP[cat.icon_name] ?? Cpu
            return (
              <Link key={cat.id} to={`/services?category=${cat.id}`}>
                <Card className="h-full transition-shadow hover:border-blue-300 hover:shadow-md">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <Icon className="h-5 w-5" />
                      </span>
                      <Badge variant="neutral">
                        {cat.supports_onsite ? 'On-site & Centre' : 'Doorstep & Walk-in'}
                      </Badge>
                    </div>
                    <CardTitle className="pt-3 text-base">{cat.name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs leading-relaxed text-slate-600">{cat.description}</p>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Popular Repair Services */}
      {popularIssues.length > 0 && (
        <section className="border-y bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">Popular Repair Services</h2>
            <p className="mt-1 text-sm text-slate-600">
              Transparent starting estimates before final technician inspection.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {popularIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <p className="text-xs font-semibold text-blue-600">{issue.category_name}</p>
                    <p className="mt-0.5 font-medium text-slate-900">{issue.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Check estimate based on your device condition
                    </p>
                  </div>
                  <Link to={`/services?category=${issue.category}`}>
                    <Button size="sm" variant="outline">
                      Check Estimate
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Why Choose Fixora */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
          Why Choose Fixora
        </h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: 'No Surprise Bills',
              desc: 'Every quotation is itemized by parts, labour, and taxes. Repairs are blocked at the backend until you approve.',
            },
            {
              icon: Wrench,
              title: 'Verified Specialists',
              desc: 'Technicians are vetted by category skills and workload limits, ensuring your device gets focused attention.',
            },
            {
              icon: Sparkles,
              title: 'Full Audit & Invoices',
              desc: 'Track timestamped status changes, view technician inspection notes, and download GST-ready invoices anytime.',
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Card key={item.title}>
                <CardHeader>
                  <Icon className="h-8 w-8 text-blue-600" />
                  <CardTitle className="pt-2">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-600">{item.desc}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {/* Live Submitted Customer Reviews (Continuous Scrolling) */}
      <section className="border-y bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">Customer Reviews</h2>
              <p className="mt-1 text-sm text-slate-600">
                Real verified ratings submitted by customers after completed repairs (hover to pause).
              </p>
            </div>
            <Link to="/customer/repairs" className="text-sm font-semibold text-blue-600 hover:underline">
              Rate a completed repair →
            </Link>
          </div>

          {reviews.length === 0 ? (
            <Card className="mt-8 border-dashed">
              <CardContent className="flex flex-col items-center justify-between gap-4 py-10 text-center sm:flex-row sm:text-left">
                <div>
                  <p className="text-base font-semibold text-slate-900">
                    No verified customer reviews submitted yet
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Once a customer completes their repair and rates their technician, their review appears here automatically.
                  </p>
                </div>
                <Link to="/customer/book">
                  <Button variant="outline">Book Your First Repair</Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="fixora-marquee-wrapper mt-8 overflow-hidden">
              <div className="fixora-marquee-track">
                {[...reviews, ...reviews].map((r, idx) => (
                  <Card key={`${r.id}-${idx}`} className="w-[320px] shrink-0 sm:w-[360px]">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 text-amber-500">
                          {Array.from({ length: r.rating }).map((_, sIdx) => (
                            <Star key={sIdx} className="h-4 w-4 fill-current" />
                          ))}
                        </div>
                        {r.technician_name && (
                          <Badge variant="info" className="text-[11px]">
                            Tech: {r.technician_name} ({r.technician_rating ?? r.rating}/5★)
                          </Badge>
                        )}
                      </div>
                      <p className="mt-3 line-clamp-3 text-sm text-slate-700">
                        “{r.comment || r.technician_comment || 'Smooth diagnosis and transparent repair.'}”
                      </p>
                      <p className="mt-4 text-xs font-semibold text-slate-900">{r.customer_name}</p>
                      <p className="text-xs text-slate-500">
                        {r.device_name} · {r.repair_reference}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
          Frequently Asked Questions
        </h2>
        <div className="mt-8 space-y-3">
          {FAQS.map((faq, idx) => (
            <div key={faq.q} className="rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                className="flex w-full items-center justify-between p-5 text-left"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
              >
                <span className="text-sm font-semibold text-slate-900 sm:text-base">{faq.q}</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    openFaq === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <div className="border-t px-5 py-4 text-sm text-slate-600">{faq.a}</div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
