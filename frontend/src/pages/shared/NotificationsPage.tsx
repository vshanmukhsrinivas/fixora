import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, MessageCircle } from 'lucide-react'
import { notificationsApi } from '@/api/endpoints'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { useAuth } from '@/contexts/AuthContext'
import { cn, formatDateTime } from '@/lib/utils'
import { buildWhatsAppShareUrl } from '@/lib/validation'

export function NotificationsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['notifications-list'],
    queryFn: () => notificationsApi.list(),
  })

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['notifications-list'] })
    await queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
  }

  const handleMarkRead = async (id: string) => {
    await notificationsApi.markRead(id)
    await refresh()
  }

  const handleMarkAll = async () => {
    await notificationsApi.markAllRead()
    await refresh()
  }

  const items = data?.results ?? []
  const prefix = user?.role === 'TECHNICIAN' ? '/technician/jobs' : '/customer/repairs'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">Real-time updates for assignments, quotations, and repairs.</p>
        </div>
        {items.some((n) => !n.is_read) && (
          <Button variant="outline" size="sm" onClick={handleMarkAll}>
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="You're all caught up!" />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card key={n.id} className={cn(!n.is_read && 'border-blue-300 bg-blue-50/40')}>
              <CardContent className="flex flex-wrap items-start justify-between gap-4 p-4">
                <div className="flex items-start gap-3">
                  <Bell className={cn('mt-1 h-4 w-4', !n.is_read ? 'text-blue-600' : 'text-slate-400')} />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                    {n.deliveries && n.deliveries.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {n.deliveries.map((d) => {
                          const isSandbox = d.provider.includes('sandbox')
                          const label = d.channel === 'IN_APP' ? 'Dashboard' : d.channel
                          return (
                            <Badge
                              key={d.id}
                              variant={
                                d.status !== 'SENT' ? 'danger' : isSandbox ? 'warning' : 'success'
                              }
                              className="text-[10px]"
                            >
                              {label}: {isSandbox ? 'Sandbox' : d.status}
                            </Badge>
                          )
                        })}
                      </div>
                    )}
                    <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.created_at)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {n.deliveries?.find(
                    (d) => d.channel === 'WHATSAPP' && d.provider.includes('sandbox'),
                  ) && (
                    <a
                      href={buildWhatsAppShareUrl(
                        n.deliveries.find((d) => d.channel === 'WHATSAPP')?.recipient,
                        `Fixora: ${n.title}. ${n.message}`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button variant="outline" size="sm">
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp
                      </Button>
                    </a>
                  )}
                  {n.repair_request && (
                    <Link to={`${prefix}/${n.repair_request}`}>
                      <Button variant="outline" size="sm">Open Repair</Button>
                    </Link>
                  )}
                  {!n.is_read && (
                    <Button variant="ghost" size="sm" onClick={() => handleMarkRead(n.id)}>
                      Mark Read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
