import { CheckCircle2, Circle, Clock } from 'lucide-react'
import { cn, formatDateTime, formatStatusLabel } from '@/lib/utils'
import type { TrackingTimeline } from '@/types/api'

export function StatusTimeline({ timeline }: { timeline: TrackingTimeline }) {
  return (
    <div className="space-y-6">
      {/* Visual Milestone Stepper */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {timeline.milestones.map((m) => (
          <div
            key={m.status}
            className={cn(
              'flex items-start gap-2.5 rounded-lg border p-3 transition-colors',
              m.is_current && 'border-blue-500 bg-blue-50/70',
              m.completed && !m.is_current && 'border-emerald-200 bg-emerald-50/50',
              !m.completed && 'border-slate-200 bg-slate-50/60 opacity-70',
            )}
          >
            {m.completed ? (
              <CheckCircle2
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  m.is_current ? 'text-blue-600' : 'text-emerald-600',
                )}
              />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">{m.label}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {m.timestamp ? formatDateTime(m.timestamp) : 'Pending'}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Detailed Audit Log */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-slate-800">Detailed Audit Log</h4>
        <ol className="relative space-y-4 border-l border-slate-200 pl-5">
          {timeline.history.map((entry) => (
            <li key={entry.id} className="relative">
              <span className="absolute -left-[25px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-blue-600 ring-4 ring-white" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-900">
                  {formatStatusLabel(entry.to_status)}
                </p>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Clock className="h-3 w-3" />
                  {formatDateTime(entry.created_at)}
                </span>
              </div>
              {entry.note && <p className="mt-1 text-xs text-slate-600">{entry.note}</p>}
              <p className="mt-0.5 text-[11px] text-slate-400">
                Updated by {entry.changed_by_name}
                {entry.changed_by_role ? ` (${entry.changed_by_role})` : ''}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
