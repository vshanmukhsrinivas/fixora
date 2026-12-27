import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  LifeBuoy,
  Users,
  Wrench,
} from 'lucide-react'
import { dashboardApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { formatCurrency, formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'

export function AdminAnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: dashboardApi.admin,
  })

  if (isLoading || !data) {
    return <Skeleton className="h-96 w-full" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Platform Operations &amp; Analytics</h1>
          <p className="text-sm text-slate-500">Live PostgreSQL metrics across bookings, technicians, and revenue.</p>
        </div>
        <Link to="/admin/repairs">
          <Button>Manage Repair Requests</Button>
        </Link>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{formatCurrency(data.total_revenue)}</p>
            <p className="mt-1 text-xs text-slate-500">Refunded: {formatCurrency(data.total_refunded)}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Repair Requests</CardTitle>
            <ClipboardList className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{data.total_requests}</p>
            <p className="mt-1 text-xs text-slate-500">
              Pending: {data.pending_requests} · Active: {data.active_repairs}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Completion Rate</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-600">{data.completion_rate}%</p>
            <p className="mt-1 text-xs text-slate-500">{data.completed_repairs} completed repairs</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Users &amp; Support</CardTitle>
            <Users className="h-4 w-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{data.total_customers} Customers</p>
            <p className="mt-1 text-xs text-slate-500">
              {data.active_technicians}/{data.total_technicians} Techs · {data.open_support_tickets} Open Tickets
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-blue-600" /> Requests by Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.status_breakdown.length === 0 ? (
              <p className="text-sm text-slate-500">No repair requests recorded yet.</p>
            ) : (
              data.status_breakdown.map((row) => (
                <div key={row.status} className="flex items-center justify-between text-sm">
                  <Badge variant={getRepairStatusTone(row.status)}>{formatStatusLabel(row.status)}</Badge>
                  <span className="font-semibold text-slate-900">{row.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wrench className="h-4 w-4 text-blue-600" /> Requests by Device Category
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.category_breakdown.length === 0 ? (
              <p className="text-sm text-slate-500">No category volume yet.</p>
            ) : (
              data.category_breakdown.map((row) => (
                <div key={row.category} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">{row.category}</span>
                  <span className="font-semibold text-slate-900">{row.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Requests */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent Repair Requests</CardTitle>
          <Link to="/admin/support" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
            <LifeBuoy className="h-3.5 w-3.5" /> Open Tickets ({data.open_support_tickets})
          </Link>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            {data.recent_requests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-600">{r.reference_code}</span>{' '}
                  <span className="font-medium text-slate-900">{r.device_name}</span>
                  <p className="text-xs text-slate-500">
                    {r.customer_name} · {formatDate(r.scheduled_date)}
                    {r.assigned_technician_name ? ` · Assigned: ${r.assigned_technician_name}` : ' · Unassigned'}
                  </p>
                </div>
                <Badge variant={getRepairStatusTone(r.status)}>{formatStatusLabel(r.status)}</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
