import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { feedbackApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatDateTime } from '@/lib/utils'

export function AdminSupportPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [responses, setResponses] = useState<Record<string, { status: string; text: string }>>({})

  const { data: ticketsData, isLoading } = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: () => feedbackApi.listTickets(),
  })
  const { data: reviews = [] } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: feedbackApi.listPublicReviews,
  })

  const handleRespond = async (id: string) => {
    const entry = responses[id] ?? { status: 'RESOLVED', text: '' }
    try {
      await feedbackApi.respondTicket(id, {
        status: entry.status,
        admin_response: entry.text,
      })
      await queryClient.invalidateQueries({ queryKey: ['admin-tickets'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] })
      toast({ title: 'Ticket updated', variant: 'success' })
    } catch (err) {
      toast({ title: 'Update failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const tickets = ticketsData?.results ?? []

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Support Tickets &amp; Customer Feedback</h1>
        {isLoading ? (
          <Skeleton className="h-48" />
        ) : tickets.length === 0 ? (
          <EmptyState title="No support tickets" description="Customer complaints and inquiries will appear here." />
        ) : (
          tickets.map((t) => {
            const state = responses[t.id] ?? { status: t.status, text: t.admin_response }
            return (
              <Card key={t.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-600">{t.ticket_code}</span>
                      <Badge variant={t.status === 'RESOLVED' ? 'success' : 'warning'}>{t.status}</Badge>
                      <Badge variant="neutral">{t.category}</Badge>
                    </div>
                    <span className="text-xs text-slate-500">
                      {t.customer_name} ({t.customer_email}) · {formatDateTime(t.created_at)}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900">{t.subject}</p>
                  <p className="text-sm text-slate-600">{t.description}</p>
                  <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                    <Select
                      className="w-40"
                      value={state.status}
                      onChange={(e) =>
                        setResponses((prev) => ({
                          ...prev,
                          [t.id]: { ...state, status: e.target.value },
                        }))
                      }
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </Select>
                    <Input
                      className="flex-1 min-w-[240px]"
                      placeholder="Write admin response..."
                      value={state.text}
                      onChange={(e) =>
                        setResponses((prev) => ({
                          ...prev,
                          [t.id]: { ...state, text: e.target.value },
                        }))
                      }
                    />
                    <Button size="sm" onClick={() => handleRespond(t.id)}>Update Ticket</Button>
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      <Card>
        <CardHeader><CardTitle>Recent Customer Reviews ({reviews.length})</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-xl border p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{r.customer_name}</span>
                <span className="inline-flex items-center gap-1 text-amber-500">
                  <Star className="h-4 w-4 fill-current" /> {r.rating}/5
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{r.repair_reference} · {r.device_name}</p>
              <p className="mt-2 text-slate-700">{r.comment || 'No written comment.'}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
