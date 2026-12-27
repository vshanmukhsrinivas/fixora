import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, PlusCircle, Search } from 'lucide-react'
import { repairsApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/input'
import { formatCurrency, formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'

export function MyRepairsPage() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['customer-repairs', search, statusFilter, page],
    queryFn: () =>
      repairsApi.list({
        page,
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  })

  const repairs = data?.results ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Repairs</h1>
          <p className="text-sm text-slate-500">All repair requests, diagnosis reports, and approvals.</p>
        </div>
        <Link to="/customer/book">
          <Button>
            <PlusCircle className="h-4 w-4" /> New Repair
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search by reference code, brand, or model..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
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
          <option value="REQUEST_SUBMITTED">Request Submitted</option>
          <option value="TECHNICIAN_ASSIGNED">Technician Assigned</option>
          <option value="CUSTOMER_APPROVAL_PENDING">Approval Pending</option>
          <option value="REPAIR_IN_PROGRESS">Repair In Progress</option>
          <option value="REPAIR_COMPLETED">Repair Completed</option>
          <option value="DELIVERED">Delivered</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : repairs.length === 0 ? (
        <EmptyState
          title="No matching repair requests"
          description="Try clearing your filters or book a new device repair."
        />
      ) : (
        <div className="space-y-3">
          {repairs.map((repair) => (
            <Card key={repair.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">
                      {repair.reference_code}
                    </span>
                    <Badge variant={getRepairStatusTone(repair.status)}>
                      {formatStatusLabel(repair.status)}
                    </Badge>
                  </div>
                  <p className="text-base font-semibold text-slate-900">{repair.device_name}</p>
                  <p className="text-xs text-slate-500">
                    {repair.category_name} · {repair.service_type.replace('_', ' ')} ·{' '}
                    {formatDate(repair.scheduled_date)}
                    {repair.assigned_technician_name
                      ? ` · Tech: ${repair.assigned_technician_name}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  {repair.latest_quotation_amount && (
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Latest Quote</p>
                      <p className="text-sm font-bold text-slate-900">
                        {formatCurrency(repair.latest_quotation_amount)}
                      </p>
                    </div>
                  )}
                  <Link to={`/customer/repairs/${repair.id}`}>
                    <Button variant="outline" size="sm">
                      Open <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {data && (data.next || data.previous) && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!data.previous}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-slate-500">Page {page}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={!data.next}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
