import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, ClipboardList, Clock, FileWarning, PlusCircle } from 'lucide-react'
import { dashboardApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { useAuth } from '@/contexts/AuthContext'
import { formatCurrency, formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'

export function CustomerDashboardPage() {
  const { user } = useAuth()
  const { data, isLoading } = useQuery({
    queryKey: ['customer-dashboard'],
    queryFn: dashboardApi.customer,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome back, {user?.full_name}</h1>
          <p className="text-sm text-slate-500">
            Track your active device repairs, review quotations, and download invoices.
          </p>
        </div>
        <Link to="/customer/book">
          <Button>
            <PlusCircle className="h-4 w-4" /> Book a Repair
          </Button>
        </Link>
      </div>

      {isLoading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Total Requests</CardTitle>
                <ClipboardList className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{data.total_repairs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Active Repairs</CardTitle>
                <Clock className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-blue-600">{data.active_repairs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Completed Repairs</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-emerald-600">{data.completed_repairs}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Awaiting Approval</CardTitle>
                <FileWarning className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-amber-600">{data.quotations_awaiting_approval}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Repair Activity</CardTitle>
              <Link to="/customer/repairs" className="text-sm font-medium text-blue-600 hover:underline">
                View all →
              </Link>
            </CardHeader>
            <CardContent>
              {data.recent_repairs.length === 0 ? (
                <EmptyState
                  title="No repair requests yet"
                  description="Book your first repair to get a transparent diagnosis and quotation."
                  action={
                    <Link to="/customer/book">
                      <Button>Book Your First Repair</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y">
                  {data.recent_repairs.map((repair) => (
                    <div key={repair.id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-blue-600">
                            {repair.reference_code}
                          </span>
                          <Badge variant={getRepairStatusTone(repair.status)}>
                            {formatStatusLabel(repair.status)}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900">{repair.device_name}</p>
                        <p className="text-xs text-slate-500">
                          {repair.category_name} · Scheduled {formatDate(repair.scheduled_date)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {repair.latest_quotation_amount && (
                          <span className="text-sm font-semibold text-slate-800">
                            {formatCurrency(repair.latest_quotation_amount)}
                          </span>
                        )}
                        <Link to={`/customer/repairs/${repair.id}`}>
                          <Button variant="outline" size="sm">
                            Details <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
