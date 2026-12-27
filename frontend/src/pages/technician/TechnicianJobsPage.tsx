import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { techniciansApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Select } from '@/components/ui/input'
import { formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'

export function TechnicianJobsPage() {
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['technician-jobs', statusFilter, page],
    queryFn: () =>
      techniciansApi.myJobs({
        page,
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  })

  const jobs = data?.results ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Assigned Jobs</h1>
          <p className="text-sm text-slate-500">Inspect devices, send quotations, and update repair progress.</p>
        </div>
        <Select
          className="w-56"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All Statuses</option>
          <option value="TECHNICIAN_ASSIGNED">Technician Assigned</option>
          <option value="DEVICE_RECEIVED">Device Received</option>
          <option value="DIAGNOSIS_IN_PROGRESS">Diagnosis In Progress</option>
          <option value="CUSTOMER_APPROVAL_PENDING">Customer Approval Pending</option>
          <option value="REPAIR_IN_PROGRESS">Repair In Progress</option>
          <option value="QUALITY_CHECK">Quality Check</option>
          <option value="REPAIR_COMPLETED">Repair Completed</option>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : jobs.length === 0 ? (
        <EmptyState title="No matching jobs" description="No jobs match the selected filter." />
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <Card key={job.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{job.reference_code}</span>
                    <Badge variant={getRepairStatusTone(job.status)}>{formatStatusLabel(job.status)}</Badge>
                    {job.is_quotation_approved && <Badge variant="success">Quotation Approved</Badge>}
                  </div>
                  <p className="mt-1 text-base font-semibold text-slate-900">{job.device_name}</p>
                  <p className="text-xs text-slate-500">
                    Customer: {job.customer_name} · {formatDate(job.scheduled_date)} · {job.time_slot_label}
                  </p>
                </div>
                <Link to={`/technician/jobs/${job.id}`}>
                  <Button size="sm">
                    Open Workbench <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
