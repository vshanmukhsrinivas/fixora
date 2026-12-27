import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  MessageCircle,
  Star,
  Wrench,
  XCircle,
} from 'lucide-react'
import {
  diagnosisApi,
  feedbackApi,
  notificationsApi,
  paymentsApi,
  quotationsApi,
  repairsApi,
} from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { AuthorizedImage } from '@/components/shared/AuthorizedImage'
import { RepairEscalationPanel } from '@/components/shared/RepairEscalationPanel'
import { StatusTimeline } from '@/components/shared/StatusTimeline'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { Label, Select, Textarea } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatCurrency, formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'
import { buildWhatsAppShareUrl } from '@/lib/validation'

export function CustomerRepairDetailPage() {
  const { id = '' } = useParams()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [quoteNote, setQuoteNote] = useState('')
  const [quoteBusy, setQuoteBusy] = useState(false)
  const [payMethod, setPayMethod] = useState('UPI')
  const [paying, setPaying] = useState(false)
  const [rating, setRating] = useState(5)
  const [techRating, setTechRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [techComment, setTechComment] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)

  const { data: repair, isLoading } = useQuery({
    queryKey: ['repair-detail', id],
    queryFn: () => repairsApi.get(id),
  })
  const { data: tracking } = useQuery({
    queryKey: ['repair-tracking', id],
    queryFn: () => repairsApi.getTracking(id),
  })
  const { data: diagnosis } = useQuery({
    queryKey: ['repair-diagnosis', id],
    queryFn: () => diagnosisApi.get(id),
  })
  const { data: quotations = [] } = useQuery({
    queryKey: ['repair-quotations', id],
    queryFn: () => quotationsApi.listForRepair(id),
  })
  const { data: paymentsData } = useQuery({
    queryKey: ['repair-payments', id],
    queryFn: () => paymentsApi.list({ repair_request: id }),
  })
  const { data: repairNotifications } = useQuery({
    queryKey: ['repair-notifications', id],
    queryFn: () => notificationsApi.list({ repair_request: id }),
  })

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['repair-detail', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-tracking', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-quotations', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-payments', id] }),
      queryClient.invalidateQueries({ queryKey: ['public-reviews'] }),
    ])
  }

  const handleQuotationAction = async (quotationId: string, action: 'approve' | 'reject' | 'clarify') => {
    if ((action === 'reject' || action === 'clarify') && !quoteNote.trim()) {
      toast({ title: 'Please enter a note explaining your decision', variant: 'error' })
      return
    }
    setQuoteBusy(true)
    try {
      if (action === 'approve') await quotationsApi.approve(quotationId, quoteNote)
      else if (action === 'reject') await quotationsApi.reject(quotationId, quoteNote)
      else await quotationsApi.clarify(quotationId, quoteNote)
      setQuoteNote('')
      await refreshAll()
      toast({ title: `Quotation ${action}d successfully`, variant: 'success' })
    } catch (err) {
      toast({ title: 'Action failed', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setQuoteBusy(false)
    }
  }

  const handleCheckout = async () => {
    setPaying(true)
    try {
      const order = await paymentsApi.createOrder({ repair_request_id: id, method: payMethod })
      if (order.sandbox_mode) {
        const sim = await paymentsApi.sandboxSimulate(order.order_id)
        await paymentsApi.verify({ ...sim, method: payMethod })
        await refreshAll()
        toast({ title: 'Payment verified & invoice generated!', variant: 'success' })
      } else {
        toast({
          title: 'Razorpay order created',
          description: `Order ID ${order.order_id} ready for gateway checkout.`,
          variant: 'default',
        })
      }
    } catch (err) {
      toast({ title: 'Payment failed', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setPaying(false)
    }
  }

  const handleDownloadInvoice = async (invoiceId: string, invoiceNumber: string) => {
    try {
      const blob = await paymentsApi.downloadInvoiceBlob(invoiceId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoiceNumber}.html`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast({ title: 'Download failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setReviewBusy(true)
    try {
      await feedbackApi.createReview({
        repair_request: id,
        rating,
        technician_rating: repair?.assigned_technician ? techRating : undefined,
        comment: reviewComment,
        technician_comment: techComment,
      })
      await refreshAll()
      toast({ title: 'Thank you for rating the repair & technician!', variant: 'success' })
    } catch (err) {
      toast({ title: 'Could not submit review', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setReviewBusy(false)
    }
  }

  if (isLoading || !repair) {
    return <Skeleton className="h-96 w-full" />
  }

  const payments = paymentsData?.results ?? []
  const successfulPayment = payments.find((p) => p.status === 'SUCCESS')
  const approvedQuotation = quotations.find((q) => q.status === 'APPROVED')
  const canReview =
    !repair.has_review &&
    ['REPAIR_COMPLETED', 'READY_FOR_DELIVERY', 'DELIVERED', 'CLOSED'].includes(repair.status)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-sm font-bold text-blue-600">{repair.reference_code}</span>
            <Badge variant={getRepairStatusTone(repair.status)}>{formatStatusLabel(repair.status)}</Badge>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {repair.device.brand_name} {repair.device.model_name}
          </h1>
          <p className="text-sm text-slate-500">
            {repair.device.category_name} · {repair.service_type.replace('_', ' ')} · Scheduled{' '}
            {formatDate(repair.scheduled_date)} ({repair.time_slot.label})
            {repair.estimated_completion_date && (
              <> · Est. Completion: <strong className="text-slate-900">{formatDate(repair.estimated_completion_date)}</strong></>
            )}
          </p>
        </div>
        <Link to={`/customer/support?repair=${repair.id}`}>
          <Button variant="outline" size="sm">Raise Support Ticket</Button>
        </Link>
      </div>

      {/* Status Timeline */}
      {tracking && (
        <Card>
          <CardHeader>
            <CardTitle>Live Repair Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusTimeline timeline={tracking} />
          </CardContent>
        </Card>
      )}

      {/* Quotations */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            Repair Quotations
          </CardTitle>
          <CardDescription>
            Repair work starts only after you approve the active quotation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {quotations.length === 0 ? (
            <p className="text-sm text-slate-500">
              No quotation has been issued yet. Your technician will submit one after inspection.
            </p>
          ) : (
            quotations.map((q) => {
              const actionable = q.status === 'PENDING_APPROVAL' || q.status === 'CLARIFICATION_REQUESTED'
              return (
                <div key={q.id} className="rounded-xl border border-slate-200 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">Quotation v{q.version}</span>
                      <Badge
                        variant={
                          q.status === 'APPROVED'
                            ? 'success'
                            : q.status === 'REJECTED'
                              ? 'danger'
                              : q.status === 'SUPERSEDED'
                                ? 'neutral'
                                : 'warning'
                        }
                      >
                        {formatStatusLabel(q.status)}
                      </Badge>
                    </div>
                    <span className="text-lg font-bold text-slate-900">{formatCurrency(q.total_amount)}</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-2">Type</th>
                          <th className="py-2">Description</th>
                          <th className="py-2">Qty</th>
                          <th className="py-2 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {q.items.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2 text-xs font-medium text-slate-500">{item.item_type}</td>
                            <td className="py-2">{item.description}</td>
                            <td className="py-2">{item.quantity}</td>
                            <td className="py-2 text-right font-medium">{formatCurrency(item.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap justify-between gap-2 border-t pt-3 text-xs text-slate-600">
                    <span>Parts: {formatCurrency(q.parts_cost)} · Labour: {formatCurrency(q.labour_cost)} · Tax: {formatCurrency(q.tax_amount)}</span>
                    {q.estimated_completion_date && (
                      <span>Est. completion: {formatDate(q.estimated_completion_date)}</span>
                    )}
                  </div>

                  {q.customer_note && (
                    <p className="rounded bg-slate-50 p-2.5 text-xs text-slate-700">
                      <strong>Your note:</strong> {q.customer_note}
                    </p>
                  )}

                  {actionable && (
                    <div className="space-y-3 border-t pt-3">
                      <Textarea
                        placeholder="Optional approval note, or required reason for rejection/clarification..."
                        value={quoteNote}
                        onChange={(e) => setQuoteNote(e.target.value)}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={quoteBusy}
                          onClick={() => handleQuotationAction(q.id, 'approve')}
                        >
                          <CheckCircle2 className="h-4 w-4" /> Approve Quotation
                        </Button>
                        <Button
                          variant="outline"
                          disabled={quoteBusy}
                          onClick={() => handleQuotationAction(q.id, 'clarify')}
                        >
                          <HelpCircle className="h-4 w-4" /> Request Clarification
                        </Button>
                        <Button
                          variant="destructive"
                          disabled={quoteBusy}
                          onClick={() => handleQuotationAction(q.id, 'reject')}
                        >
                          <XCircle className="h-4 w-4" /> Reject
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Payments & Invoice */}
      {(approvedQuotation || successfulPayment) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-blue-600" />
              Payment &amp; Invoice
            </CardTitle>
          </CardHeader>
          <CardContent>
            {successfulPayment ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-emerald-50 p-4">
                <div>
                  <p className="font-semibold text-emerald-900">
                    Paid {formatCurrency(successfulPayment.amount)} via {successfulPayment.method}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Transaction {successfulPayment.gateway_payment_id}
                    {successfulPayment.invoice ? ` · Invoice ${successfulPayment.invoice.invoice_number}` : ''}
                  </p>
                </div>
                {successfulPayment.invoice && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      handleDownloadInvoice(
                        successfulPayment.invoice!.id,
                        successfulPayment.invoice!.invoice_number,
                      )
                    }
                  >
                    <Download className="h-4 w-4" /> Download Invoice
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    Approved Quotation Total:{' '}
                    <span className="text-lg font-bold text-slate-900">
                      {formatCurrency(approvedQuotation?.total_amount)}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Secured by server-side cryptographic signature verification.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Select className="w-36" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                    <option value="NETBANKING">Net Banking</option>
                    <option value="WALLET">Wallet</option>
                  </Select>
                  <Button disabled={paying} onClick={handleCheckout}>
                    {paying ? 'Processing...' : 'Pay Now'}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Diagnosis + Details Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-blue-600" />
              Technician Diagnosis
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!diagnosis ? (
              <p className="text-sm text-slate-500">
                Diagnosis findings will appear here once the technician inspects your device.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs font-semibold text-slate-500">Summary</p>
                  <p className="mt-0.5 text-slate-800">{diagnosis.diagnosis_summary}</p>
                </div>
                {diagnosis.identified_faults.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Identified Faults</p>
                    <ul className="mt-1 list-disc pl-5 text-slate-700">
                      {diagnosis.identified_faults.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-slate-500">Recommended Repair</p>
                  <p className="mt-0.5 text-slate-800">{diagnosis.recommended_repair}</p>
                </div>
                {diagnosis.images.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    {diagnosis.images.map((img) => (
                      <AuthorizedImage key={img.id} fileUrl={img.file_url} alt={img.caption || 'Inspection'} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Booking Info &amp; Uploaded Photos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500">Reported Issue</p>
              <p className="mt-0.5 text-slate-800">{repair.issue_description}</p>
            </div>
            {repair.assigned_technician_info && (
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500">Assigned Technician (Nearest Match)</p>
                  {repair.assigned_technician_info.average_rating != null && (
                    <Badge variant="info">
                      ★ {repair.assigned_technician_info.average_rating}/5 ({repair.assigned_technician_info.review_count})
                    </Badge>
                  )}
                </div>
                <p className="font-medium text-slate-900">
                  {repair.assigned_technician_info.full_name} ({repair.assigned_technician_info.employee_code})
                </p>
                <p className="text-xs text-slate-500">
                  {repair.assigned_technician_info.years_experience} yrs experience
                </p>
              </div>
            )}
            {repair.assigned_supervisor_info && (
              <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                <p className="text-xs font-semibold text-blue-700">Assigned Repair Supervisor</p>
                <p className="font-medium text-slate-900">{repair.assigned_supervisor_info.full_name}</p>
                <p className="text-xs text-slate-500">{repair.assigned_supervisor_info.email}</p>
              </div>
            )}
            {repair.images.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-500">Your Uploaded Photos</p>
                <div className="grid grid-cols-2 gap-2">
                  {repair.images.map((img) => (
                    <AuthorizedImage key={img.id} fileUrl={img.file_url} alt={img.caption || 'Device damage'} />
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Communication & Delivery Acknowledgements */}
      {repairNotifications && repairNotifications.results.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Acknowledgements &amp; Progress Alerts</CardTitle>
            <CardDescription>
              Sent via Email, WhatsApp/SMS, and Dashboard based on your contact preferences.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {repairNotifications.results.some((n) =>
              n.deliveries?.some((d) => d.provider.includes('sandbox')),
            ) && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                <strong>Local Sandbox Mode:</strong> WhatsApp/SMS messages are simulated locally
                (logged in the backend terminal) because live Twilio / Meta WhatsApp Cloud API
                credentials are not configured in <code>.env</code> yet.
              </div>
            )}
            {repairNotifications.results.map((notif) => {
              const waSandbox = notif.deliveries?.find(
                (d) => d.channel === 'WHATSAPP' && d.provider.includes('sandbox'),
              )
              const waHref = waSandbox
                ? buildWhatsAppShareUrl(
                    repair.contact_phone || waSandbox.recipient,
                    `Fixora: ${notif.title}. ${notif.message}`,
                  )
                : null

              return (
                <div key={notif.id} className="rounded-lg border p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{notif.title}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {notif.deliveries?.map((d) => {
                        const isSandbox = d.provider.includes('sandbox')
                        const label = d.channel === 'IN_APP' ? 'Dashboard' : d.channel
                        return (
                          <Badge
                            key={d.id}
                            variant={
                              d.status !== 'SENT' ? 'danger' : isSandbox ? 'warning' : 'success'
                            }
                          >
                            {label}
                            {isSandbox ? ' (Sandbox)' : ''}
                          </Badge>
                        )
                      })}
                      {waHref && (
                        <a href={waHref} target="_blank" rel="noopener noreferrer">
                          <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]">
                            <MessageCircle className="h-3 w-3 text-emerald-600" /> Send via WhatsApp
                          </Button>
                        </a>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-slate-600">{notif.message}</p>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Escalate Issue to Supervisor */}
      <RepairEscalationPanel
        repairId={repair.id}
        supervisorInfo={repair.assigned_supervisor_info}
        escalations={repair.escalations}
        onCreated={refreshAll}
      />

      {/* Review Completed Repair & Technician */}
      {canReview && (
        <Card>
          <CardHeader>
            <CardTitle>Rate Your Repair &amp; Assigned Technician</CardTitle>
            <CardDescription>
              Share feedback on overall repair quality and the technician assigned to your device.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <Label>Overall Service Rating</Label>
                <div className="mt-1 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1"
                      aria-label={`Rate service ${star} stars`}
                    >
                      <Star
                        className={`h-6 w-6 ${
                          star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              {repair.assigned_technician_info && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                  <Label>
                    Technician Rating — {repair.assigned_technician_info.full_name}
                  </Label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setTechRating(star)}
                        className="p-1"
                        aria-label={`Rate technician ${star} stars`}
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= techRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <Textarea
                    placeholder={`Review for ${repair.assigned_technician_info.full_name} (punctuality, communication, repair skill)...`}
                    value={techComment}
                    onChange={(e) => setTechComment(e.target.value)}
                  />
                </div>
              )}
              <div>
                <Label>Overall Experience Review</Label>
                <Textarea
                  className="mt-1"
                  placeholder="Share how the diagnosis, pricing transparency, and repair went..."
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={reviewBusy}>
                {reviewBusy ? 'Submitting...' : 'Submit Rating & Review'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
