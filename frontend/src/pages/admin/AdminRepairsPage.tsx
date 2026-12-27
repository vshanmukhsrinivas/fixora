import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, UserCheck } from 'lucide-react'
import { assignmentsApi, repairsApi, techniciansApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatCurrency, formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'

export function AdminRepairsPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedTechs, setSelectedTechs] = useState<Record<string, string>>({})

  const { data: repairsData, isLoading } = useQuery({
    queryKey: ['admin-repairs', search, statusFilter],
    queryFn: () =>
      repairsApi.list({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  })
  const { data: techData } = useQuery({
    queryKey: ['admin-technicians'],
    queryFn: () => techniciansApi.list(),
  })

  const repairs = repairsData?.results ?? []
  const technicians = (techData?.results ?? []).filter((t) => t.is_active && t.is_available)

  const handleAssign = async (repairId: string) => {
    const techUserId = selectedTechs[repairId]
    if (!techUserId) {
      toast({ title: 'Select a technician first', variant: 'error' })
      return
    }
    try {
      await assignmentsApi.assign(repairId, { technician_id: techUserId })
      await queryClient.invalidateQueries({ queryKey: ['admin-repairs'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] })
      toast({ title: 'Technician assigned', variant: 'success' })
    } catch (err) {
      toast({ title: 'Assignment failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Repair Requests &amp; Assignments</h1>
        <p className="text-sm text-slate-500">Assign or reassign technicians and monitor job progress.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search reference code, device, or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select className="w-56" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="REQUEST_SUBMITTED">Request Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="TECHNICIAN_ASSIGNED">Technician Assigned</option>
          <option value="DIAGNOSIS_IN_PROGRESS">Diagnosis In Progress</option>
          <option value="CUSTOMER_APPROVAL_PENDING">Customer Approval Pending</option>
          <option value="REPAIR_IN_PROGRESS">Repair In Progress</option>
          <option value="REPAIR_COMPLETED">Repair Completed</option>
          <option value="DELIVERED">Delivered</option>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : repairs.length === 0 ? (
        <EmptyState title="No repair requests found" description="Try adjusting your search filters." />
      ) : (
        <div className="space-y-3">
          {repairs.map((repair) => (
            <Card key={repair.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{repair.reference_code}</span>
                    <Badge variant={getRepairStatusTone(repair.status)}>{formatStatusLabel(repair.status)}</Badge>
                    {repair.latest_quotation_amount && (
                      <Badge variant="info">{formatCurrency(repair.latest_quotation_amount)}</Badge>
                    )}
                  </div>
                  <p className="text-base font-semibold text-slate-900">
                    {repair.device_name} ({repair.category_name})
                  </p>
                  <p className="text-xs text-slate-500">
                    Customer: {repair.customer_name} · {formatDate(repair.scheduled_date)} ·{' '}
                    {repair.assigned_technician_name
                      ? `Assigned: ${repair.assigned_technician_name}`
                      : 'Unassigned'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    className="w-52"
                    value={selectedTechs[repair.id] ?? ''}
                    onChange={(e) =>
                      setSelectedTechs((prev) => ({ ...prev, [repair.id]: e.target.value }))
                    }
                  >
                    <option value="">Assign / Reassign Tech...</option>
                    {technicians.map((t) => (
                      <option key={t.id} value={t.user_id}>
                        {t.full_name} ({t.active_jobs_count}/{t.max_concurrent_jobs})
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" onClick={() => handleAssign(repair.id)}>
                    <UserCheck className="h-4 w-4" /> Assign
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
