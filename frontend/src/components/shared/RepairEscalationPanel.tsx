import { useState } from 'react'
import { AlertOctagon, Shield } from 'lucide-react'
import { extractApiErrorMessage } from '@/api/client'
import { feedbackApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatDateTime, formatStatusLabel } from '@/lib/utils'
import type { EscalationCategory, EscalationPriority, RepairDetail, RepairEscalation } from '@/types/api'

const CATEGORIES: Array<{ value: EscalationCategory; label: string }> = [
  { value: 'DELAY', label: 'Repair Delay' },
  { value: 'PARTS_ISSUE', label: 'Spare Parts Issue' },
  { value: 'QUALITY', label: 'Repair Quality' },
  { value: 'PRICING_DISPUTE', label: 'Quotation / Pricing' },
  { value: 'CUSTOMER_UNREACHABLE', label: 'Customer Unreachable' },
  { value: 'TECHNICAL_BLOCKER', label: 'Technical Blocker' },
  { value: 'OTHER', label: 'Other' },
]

export function RepairEscalationPanel({
  repairId,
  supervisorInfo,
  escalations = [],
  onCreated,
}: {
  repairId: string
  supervisorInfo?: RepairDetail['assigned_supervisor_info']
  escalations?: RepairEscalation[]
  onCreated: () => Promise<void>
}) {
  const { toast } = useToast()
  const [category, setCategory] = useState<EscalationCategory>('DELAY')
  const [priority, setPriority] = useState<EscalationPriority>('HIGH')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!subject.trim() || description.trim().length < 5) {
      toast({ title: 'Enter a clear subject and description', variant: 'error' })
      return
    }
    setBusy(true)
    try {
      await feedbackApi.createEscalation({
        repair_request: repairId,
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
      })
      setSubject('')
      setDescription('')
      await onCreated()
      toast({ title: 'Issue escalated to supervisor', variant: 'success' })
    } catch (err) {
      toast({ title: 'Escalation failed', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertOctagon className="h-5 w-5 text-amber-600" />
              Supervisor Monitoring &amp; Issue Escalation
            </CardTitle>
            <CardDescription>
              Both customers and technicians can escalate blockers directly to the supervising engineer.
            </CardDescription>
          </div>
          {supervisorInfo && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 py-1.5 text-xs">
              <Shield className="h-4 w-4 text-blue-600" />
              <div>
                <p className="font-semibold text-foreground">Supervisor: {supervisorInfo.full_name}</p>
                <p className="text-muted-foreground">{supervisorInfo.email}</p>
              </div>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {escalations.length > 0 && (
          <div className="space-y-2.5">
            {escalations.map((esc) => (
              <div key={esc.id} className="rounded-xl border border-border bg-secondary/30 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-blue-600">{esc.escalation_code}</span>
                    <Badge
                      variant={
                        esc.status === 'RESOLVED' ? 'success' : esc.status === 'UNDER_REVIEW' ? 'info' : 'warning'
                      }
                    >
                      {formatStatusLabel(esc.status)}
                    </Badge>
                    <Badge variant={esc.priority === 'CRITICAL' || esc.priority === 'HIGH' ? 'danger' : 'neutral'}>
                      {esc.priority}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground">
                    Raised by {esc.raised_by_name} ({esc.raised_by_role}) · {formatDateTime(esc.created_at)}
                  </span>
                </div>
                <p className="text-sm font-semibold text-foreground">{esc.subject}</p>
                <p className="text-muted-foreground">{esc.description}</p>
                {esc.supervisor_notes && (
                  <p className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
                    <strong>Supervisor Note:</strong> {esc.supervisor_notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Escalate an Issue to Supervisor
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <Select
                className="mt-1.5"
                value={category}
                onChange={(e) => setCategory(e.target.value as EscalationCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select
                className="mt-1.5"
                value={priority}
                onChange={(e) => setPriority(e.target.value as EscalationPriority)}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </Select>
            </div>
          </div>
          <div>
            <Label>Subject</Label>
            <Input
              className="mt-1.5"
              placeholder="Short summary of the escalation"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Details</Label>
            <Textarea
              className="mt-1.5"
              placeholder="Describe the delay, blocker, quality concern, or parts shortage..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? 'Escalating...' : 'Escalate to Supervisor'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
