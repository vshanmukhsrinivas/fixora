import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertOctagon, CheckCircle2, Clock, Shield, Wrench } from 'lucide-react'
import { extractApiErrorMessage } from '@/api/client'
import { dashboardApi, feedbackApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { Label, Select, Textarea } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatDate, formatDateTime, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'
import type { RepairEscalation } from '@/types/api'

export function SupervisorDashboardPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [selectedEscalation, setSelectedEscalation] = useState<RepairEscalation | null>(null)
  const [nextStatus, setNextStatus] = useState('UNDER_REVIEW')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['supervisor-dashboard'],
    queryFn: dashboardApi.supervisor,
  })

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    )
  }

  const handleRespond = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEscalation) return
    setSaving(true)
    try {
      await feedbackApi.respondEscalation(selectedEscalation.id, {
        status: nextStatus,
        supervisor_notes: notes,
      })
      setSelectedEscalation(null)
      setNotes('')
      await queryClient.invalidateQueries({ queryKey: ['supervisor-dashboard'] })
      toast({ title: 'Escalation updated', variant: 'success' })
    } catch (err) {
      toast({ title: 'Update failed', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Shield className="h-6 w-6 text-blue-600" />
            Supervisor Monitoring &amp; Escalations
          </h1>
          <p className="text-sm text-slate-500">
            Monitor assigned technicians, SLA timelines, and resolve customer or technician escalations.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Supervised Repairs', value: data.total_supervised, icon: Wrench, color: 'text-blue-600' },
          { label: 'Active in Progress', value: data.active_supervised, icon: Clock, color: 'text-amber-600' },
          { label: 'Open Escalations', value: data.open_escalations, icon: AlertOctagon, color: 'text-red-600' },
          { label: 'Completed Repairs', value: data.completed_supervised, icon: CheckCircle2, color: 'text-emerald-600' },
        ].map((kpi) => {
          const Icon = kpi.icon
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{kpi.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{kpi.value}</p>
                </div>
                <Icon className={`h-8 w-8 ${kpi.color}`} />
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Escalations Queue */}
      <Card>
        <CardHeader>
          <CardTitle>Escalations Queue ({data.escalations.length})</CardTitle>
          <CardDescription>
            Issues raised by customers or assigned technicians requiring supervisor action.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.escalations.length === 0 ? (
            <p className="text-sm text-slate-500">No escalations filed yet. All supervised repairs are on track.</p>
          ) : (
            data.escalations.map((esc) => (
              <div key={esc.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{esc.escalation_code}</span>
                    {esc.repair_reference && (
                      <Badge variant="neutral">{esc.repair_reference}</Badge>
                    )}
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
                    <Badge variant="info">By {esc.raised_by_role}</Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedEscalation(esc)
                      setNextStatus(esc.status === 'OPEN' ? 'UNDER_REVIEW' : esc.status)
                      setNotes(esc.supervisor_notes || '')
                    }}
                  >
                    Respond / Resolve
                  </Button>
                </div>
                <p className="font-semibold text-slate-900">{esc.subject}</p>
                <p className="text-sm text-slate-600">{esc.description}</p>
                <p className="text-xs text-slate-500">
                  Raised by {esc.raised_by_name} · {esc.device_name} · {formatDateTime(esc.created_at)}
                </p>
                {esc.supervisor_notes && (
                  <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                    <strong>Supervisor Notes:</strong> {esc.supervisor_notes}
                  </p>
                )}
              </div>
            ))
          )}

          {selectedEscalation && (
            <form onSubmit={handleRespond} className="space-y-3 rounded-xl border-2 border-blue-200 bg-blue-50/40 p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-slate-900">
                  Respond to {selectedEscalation.escalation_code}
                </p>
                <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedEscalation(null)}>
                  Cancel
                </Button>
              </div>
              <div>
                <Label>Status</Label>
                <Select className="mt-1" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                  <option value="OPEN">Open</option>
                  <option value="UNDER_REVIEW">Under Supervisor Review</option>
                  <option value="RESOLVED">Resolved</option>
                </Select>
              </div>
              <div>
                <Label>Supervisor Action Notes</Label>
                <Textarea
                  className="mt-1"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Document steps taken, SLA adjustment, or customer/technician coordination..."
                  required
                />
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Supervisor Response'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Monitored Repairs Table */}
      <Card>
        <CardHeader>
          <CardTitle>Monitored Repairs ({data.recent_repairs.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recent_repairs.length === 0 ? (
            <p className="text-sm text-slate-500">No repairs under supervision yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4">Reference</th>
                    <th className="py-2.5 pr-4">Device</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Technician</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Est. Completion</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.recent_repairs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-bold text-blue-600">{r.reference_code}</td>
                      <td className="py-3 pr-4 font-medium text-slate-900">{r.device_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.customer_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.assigned_technician_name || 'Unassigned'}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={getRepairStatusTone(r.status)}>{formatStatusLabel(r.status)}</Badge>
                      </td>
                      <td className="py-3 text-xs text-slate-500">
                        {r.estimated_completion_date ? formatDate(r.estimated_completion_date) : formatDate(r.scheduled_date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
