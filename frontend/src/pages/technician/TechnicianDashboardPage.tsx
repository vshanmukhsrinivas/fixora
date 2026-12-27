import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Clock, Wrench } from 'lucide-react'
import { dashboardApi, techniciansApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { useToast } from '@/contexts/ToastContext'
import { formatDate, formatStatusLabel, getRepairStatusTone } from '@/lib/utils'

export function TechnicianDashboardPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data: stats, isLoading } = useQuery({
    queryKey: ['technician-dashboard'],
    queryFn: dashboardApi.technician,
  })
  const { data: profile } = useQuery({
    queryKey: ['technician-me'],
    queryFn: techniciansApi.me,
  })

  const toggleAvailability = async () => {
    if (!profile) return
    try {
      await techniciansApi.updateMe({ is_available: !profile.is_available })
      await queryClient.invalidateQueries({ queryKey: ['technician-me'] })
      toast({
        title: !profile.is_available ? 'Marked Available' : 'Marked Unavailable',
        variant: 'success',
      })
    } catch (err) {
      toast({ title: 'Update failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Technician Workspace</h1>
          <p className="text-sm text-slate-500">
            {profile ? `${profile.employee_code} · ${profile.years_experience} yrs experience` : 'Manage assigned repairs, diagnoses, and quotations.'}
          </p>
        </div>
        {profile && (
          <Button
            variant={profile.is_available ? 'default' : 'outline'}
            onClick={toggleAvailability}
          >
            {profile.is_available ? 'Available for New Jobs' : 'Unavailable (Paused)'}
          </Button>
        )}
      </div>

      {isLoading || !stats ? (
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
                <CardTitle className="text-sm font-medium text-slate-500">Total Assigned</CardTitle>
                <Wrench className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent><p className="text-3xl font-bold">{stats.total_assigned}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Pending Acceptance</CardTitle>
                <Clock className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent><p className="text-3xl font-bold text-amber-600">{stats.pending_acceptance}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Active Jobs</CardTitle>
                <Wrench className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent><p className="text-3xl font-bold text-blue-600">{stats.active_jobs}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Completed</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent><p className="text-3xl font-bold text-emerald-600">{stats.completed_jobs}</p></CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Assigned Job Queue</CardTitle>
              <Link to="/technician/jobs" className="text-sm font-medium text-blue-600 hover:underline">
                View all →
              </Link>
            </CardHeader>
            <CardContent>
              {stats.recent_jobs.length === 0 ? (
                <EmptyState
                  title="No jobs assigned yet"
                  description="Assigned jobs from the service coordinator will appear here."
                />
              ) : (
                <div className="divide-y">
                  {stats.recent_jobs.map((job) => (
                    <div key={job.id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-blue-600">{job.reference_code}</span>
                          <Badge variant={getRepairStatusTone(job.status)}>{formatStatusLabel(job.status)}</Badge>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {job.device_name} — {job.customer_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {job.category_name} · {formatDate(job.scheduled_date)} · {job.time_slot_label}
                        </p>
                      </div>
                      <Link to={`/technician/jobs/${job.id}`}>
                        <Button size="sm">
                          Open Workbench <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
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
