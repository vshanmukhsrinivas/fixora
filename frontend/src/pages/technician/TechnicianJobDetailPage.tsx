import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Plus, Trash2 } from 'lucide-react'
import {
  assignmentsApi,
  diagnosisApi,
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
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatCurrency, formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'
import { getTodayDateString } from '@/lib/validation'

interface DraftItem {
  item_type: 'PART' | 'LABOUR' | 'TAX' | 'OTHER'
  description: string
  quantity: number
  unit_price: string
}

export function TechnicianJobDetailPage() {
  const { id = '' } = useParams()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data: repair, isLoading } = useQuery({
    queryKey: ['repair-detail', id],
    queryFn: () => repairsApi.get(id),
  })
  const { data: tracking } = useQuery({
    queryKey: ['repair-tracking', id],
    queryFn: () => repairsApi.getTracking(id),
  })
  const { data: assignments = [] } = useQuery({
    queryKey: ['repair-assignments', id],
    queryFn: () => assignmentsApi.list(id),
  })
  const { data: diagnosis } = useQuery({
    queryKey: ['repair-diagnosis', id],
    queryFn: () => diagnosisApi.get(id),
  })
  const { data: quotations = [] } = useQuery({
    queryKey: ['repair-quotations', id],
    queryFn: () => quotationsApi.listForRepair(id),
  })

  // Status update state
  const [targetStatus, setTargetStatus] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [rejectNote, setRejectNote] = useState('')
  const [acceptEstDate, setAcceptEstDate] = useState('')

  // Diagnosis form state
  const [diagSummary, setDiagSummary] = useState('')
  const [diagFaults, setDiagFaults] = useState('')
  const [diagRec, setDiagRec] = useState('')
  const [diagPartsNotes, setDiagPartsNotes] = useState('')
  const [diagEstDate, setDiagEstDate] = useState('')
  const [diagFiles, setDiagFiles] = useState<File[]>([])

  // Quotation form state
  const [items, setItems] = useState<DraftItem[]>([
    { item_type: 'PART', description: '', quantity: 1, unit_price: '0.00' },
    { item_type: 'LABOUR', description: 'Inspection & repair labour', quantity: 1, unit_price: '500.00' },
  ])
  const [taxRate, setTaxRate] = useState('18.00')
  const [quoteNotes, setQuoteNotes] = useState('')
  const [quoteEstDate, setQuoteEstDate] = useState('')

  useEffect(() => {
    if (diagnosis) {
      setDiagSummary(diagnosis.diagnosis_summary)
      setDiagFaults(diagnosis.identified_faults.join('\n'))
      setDiagRec(diagnosis.recommended_repair)
      setDiagPartsNotes(diagnosis.required_parts_notes)
      setDiagEstDate(diagnosis.estimated_completion_date ?? '')
    }
  }, [diagnosis])

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['repair-detail', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-tracking', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-assignments', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-diagnosis', id] }),
      queryClient.invalidateQueries({ queryKey: ['repair-quotations', id] }),
      queryClient.invalidateQueries({ queryKey: ['technician-dashboard'] }),
    ])
  }

  const handleAssignmentRespond = async (assignmentId: string, accept: boolean) => {
    if (accept && acceptEstDate && acceptEstDate < getTodayDateString()) {
      toast({ title: 'Estimated completion date cannot be in the past', variant: 'error' })
      return
    }
    try {
      await assignmentsApi.respond(assignmentId, {
        accept,
        note: accept ? '' : rejectNote,
        estimated_completion_date: accept ? acceptEstDate || null : undefined,
      })
      if (accept && acceptEstDate) {
        setDiagEstDate(acceptEstDate)
      }
      await refreshAll()
      toast({ title: accept ? 'Assignment accepted' : 'Assignment rejected', variant: 'success' })
    } catch (err) {
      toast({ title: 'Action failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleTransition = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!targetStatus) return
    try {
      await repairsApi.transition(id, { status: targetStatus, note: statusNote })
      setTargetStatus('')
      setStatusNote('')
      await refreshAll()
      toast({ title: 'Status updated', variant: 'success' })
    } catch (err) {
      toast({ title: 'Transition blocked', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleSaveDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await diagnosisApi.save(id, {
        diagnosis_summary: diagSummary,
        identified_faults: diagFaults
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        recommended_repair: diagRec,
        required_parts_notes: diagPartsNotes,
        estimated_completion_date: diagEstDate || null,
      })
      if (diagFiles.length > 0) {
        await diagnosisApi.uploadImages(id, diagFiles)
        setDiagFiles([])
      }
      await refreshAll()
      toast({ title: 'Diagnosis saved', variant: 'success' })
    } catch (err) {
      toast({ title: 'Failed to save diagnosis', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await quotationsApi.create(id, {
        items,
        tax_rate_percent: taxRate,
        estimated_completion_date: quoteEstDate || null,
        notes: quoteNotes,
      })
      await refreshAll()
      toast({ title: 'Quotation issued to customer', variant: 'success' })
    } catch (err) {
      toast({ title: 'Quotation failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  if (isLoading || !repair) return <Skeleton className="h-96 w-full" />

  const pendingAssignment = assignments.find((a) => a.status === 'PENDING')
  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * (Number.parseFloat(item.unit_price) || 0),
    0,
  )
  const estTotal = subtotal * (1 + (Number.parseFloat(taxRate) || 0) / 100)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-blue-600">{repair.reference_code}</span>
            <Badge variant={getRepairStatusTone(repair.status)}>{formatStatusLabel(repair.status)}</Badge>
            {repair.is_quotation_approved ? (
              <Badge variant="success">Quotation Approved</Badge>
            ) : (
              <Badge variant="warning">Approval Pending / Required</Badge>
            )}
          </div>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold text-slate-900">
            <span>{repair.device.brand_name} {repair.device.model_name}</span>
            {repair.device.is_model_verified === false && (
              <Badge variant="warning">Unverified Custom Model</Badge>
            )}
          </h1>
          <p className="text-sm text-slate-500">
            Customer: {repair.contact_name} ({repair.contact_phone}) · Scheduled{' '}
            {formatDate(repair.scheduled_date)}
            {repair.estimated_completion_date && (
              <> · Est. Completion <strong className="text-foreground">{formatDate(repair.estimated_completion_date)}</strong></>
            )}
            {repair.assigned_supervisor_info && (
              <> · Supervisor: <strong className="text-foreground">{repair.assigned_supervisor_info.full_name}</strong></>
            )}
          </p>
        </div>
      </div>

      {/* Pending Acceptance Banner */}
      {pendingAssignment && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="space-y-3 p-4">
            <div>
              <p className="font-semibold text-amber-900">New Job Assignment Pending Your Acceptance</p>
              <p className="text-xs text-amber-800">{pendingAssignment.note || 'Pick an estimated completion date and accept, or reject with a reason.'}</p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="accept_est_date" className="text-xs text-amber-900">
                  Estimated Completion Date (Calendar)
                </Label>
                <Input
                  id="accept_est_date"
                  type="date"
                  min={getTodayDateString()}
                  className="mt-1 w-48 bg-white"
                  value={acceptEstDate}
                  onChange={(e) => setAcceptEstDate(e.target.value)}
                />
              </div>
              <Button size="sm" onClick={() => handleAssignmentRespond(pendingAssignment.id, true)}>
                Accept Job
              </Button>
              <Input
                className="w-56 bg-white"
                placeholder="Reason (required to reject)"
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
              />
              <Button
                size="sm"
                variant="destructive"
                onClick={() => handleAssignmentRespond(pendingAssignment.id, false)}
              >
                Reject
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status Transition Controls + Customer Issue */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Update Repair Status</CardTitle>
            <CardDescription>Only valid state machine transitions are permitted.</CardDescription>
          </CardHeader>
          <CardContent>
            {!repair.is_quotation_approved && repair.allowed_next_statuses.includes('REPAIR_IN_PROGRESS') && (
              <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Backend rule active: <strong>Repair In Progress</strong> cannot be selected until
                  the customer approves the active quotation.
                </span>
              </div>
            )}
            <form onSubmit={handleTransition} className="space-y-3">
              <div>
                <Label>Next Status</Label>
                <Select
                  className="mt-1.5"
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                >
                  <option value="">Select next status...</option>
                  {repair.allowed_next_statuses
                    .filter((s) => s !== 'REJECTED')
                    .map((s) => {
                      const blocked = s === 'REPAIR_IN_PROGRESS' && !repair.is_quotation_approved
                      return (
                        <option key={s} value={s} disabled={blocked}>
                          {formatStatusLabel(s)} {blocked ? '(Requires Customer Approval)' : ''}
                        </option>
                      )
                    })}
                </Select>
              </div>
              <div>
                <Label>Progress Note</Label>
                <Textarea
                  className="mt-1.5"
                  placeholder="Optional inspection or work progress note..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={!targetStatus}>Apply Status Update</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer Issue &amp; Photos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-slate-800">{repair.issue_description}</p>
            {repair.issues.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {repair.issues.map((iss) => (
                  <Badge key={iss.id} variant="neutral">{iss.title}</Badge>
                ))}
              </div>
            )}
            {repair.images.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                {repair.images.map((img) => (
                  <AuthorizedImage key={img.id} fileUrl={img.file_url} alt={img.caption || 'Customer upload'} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Diagnosis Form */}
      <Card>
        <CardHeader>
          <CardTitle>Inspection &amp; Diagnosis Report</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveDiagnosis} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Diagnosis Summary *</Label>
              <Textarea
                className="mt-1.5"
                required
                value={diagSummary}
                onChange={(e) => setDiagSummary(e.target.value)}
              />
            </div>
            <div>
              <Label>Identified Faults (one per line)</Label>
              <Textarea
                className="mt-1.5"
                value={diagFaults}
                onChange={(e) => setDiagFaults(e.target.value)}
                placeholder="Damaged OLED flex cable&#10;Worn battery at 72% health"
              />
            </div>
            <div>
              <Label>Recommended Repair *</Label>
              <Textarea
                className="mt-1.5"
                required
                value={diagRec}
                onChange={(e) => setDiagRec(e.target.value)}
              />
            </div>
            <div>
              <Label>Required Parts Notes</Label>
              <Input
                className="mt-1.5"
                value={diagPartsNotes}
                onChange={(e) => setDiagPartsNotes(e.target.value)}
              />
            </div>
            <div>
              <Label>Estimated Completion Date</Label>
              <Input
                type="date"
                className="mt-1.5"
                value={diagEstDate}
                onChange={(e) => setDiagEstDate(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Attach Inspection Photos (optional)</Label>
              <Input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="mt-1.5"
                onChange={(e) => setDiagFiles(Array.from(e.target.files ?? []))}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Save Diagnosis Report</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Versioned Quotation Builder */}
      <Card>
        <CardHeader>
          <CardTitle>
            {quotations.length > 0 ? `Issue Revised Quotation (v${quotations[0].version + 1})` : 'Create Quotation (v1)'}
          </CardTitle>
          <CardDescription>
            Previous quotation versions remain preserved for auditability.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleCreateQuotation} className="space-y-4">
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-12">
                  <Select
                    className="sm:col-span-2"
                    value={item.item_type}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, item_type: e.target.value as DraftItem['item_type'] } : row,
                        ),
                      )
                    }
                  >
                    <option value="PART">Part</option>
                    <option value="LABOUR">Labour</option>
                    <option value="OTHER">Other</option>
                  </Select>
                  <Input
                    className="sm:col-span-5"
                    placeholder="Line item description"
                    required
                    value={item.description}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row)),
                      )
                    }
                  />
                  <Input
                    className="sm:col-span-2"
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: Number(e.target.value) || 1 } : row,
                        ),
                      )
                    }
                  />
                  <Input
                    className="sm:col-span-2"
                    type="number"
                    step="0.01"
                    min={0}
                    value={item.unit_price}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, unit_price: e.target.value } : row)),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={items.length === 1}
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { item_type: 'PART', description: '', quantity: 1, unit_price: '0.00' },
                  ])
                }
              >
                <Plus className="h-4 w-4" /> Add Line Item
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label>GST / Tax (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  className="mt-1.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
              <div>
                <Label>Est. Completion Date</Label>
                <Input
                  type="date"
                  className="mt-1.5"
                  value={quoteEstDate}
                  onChange={(e) => setQuoteEstDate(e.target.value)}
                />
              </div>
              <div>
                <Label>Notes for Customer</Label>
                <Input
                  className="mt-1.5"
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
              <p className="text-sm font-semibold text-slate-900">
                Estimated Total: <span className="text-lg text-blue-600">{formatCurrency(estTotal)}</span>
              </p>
              <Button type="submit">Send Quotation to Customer</Button>
            </div>
          </form>

          {quotations.length > 0 && (
            <div className="space-y-2 border-t pt-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Quotation History</p>
              {quotations.map((q) => (
                <div key={q.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span>
                    v{q.version} — {formatCurrency(q.total_amount)} ({formatStatusLabel(q.status)})
                  </span>
                  {q.customer_note && <span className="text-slate-600">Note: {q.customer_note}</span>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <RepairEscalationPanel
        repairId={repair.id}
        supervisorInfo={repair.assigned_supervisor_info}
        escalations={repair.escalations}
        onCreated={refreshAll}
      />

      {tracking && (
        <Card>
          <CardHeader><CardTitle>Status Audit Trail</CardTitle></CardHeader>
          <CardContent><StatusTimeline timeline={tracking} /></CardContent>
        </Card>
      )}
    </div>
  )
}
