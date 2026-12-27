import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { feedbackApi, repairsApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatDateTime } from '@/lib/utils'

export function CustomerSupportPage() {
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [repairRequest, setRepairRequest] = useState(searchParams.get('repair') ?? '')
  const [category, setCategory] = useState('OTHER')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { data: ticketsData, isLoading } = useQuery({
    queryKey: ['customer-tickets'],
    queryFn: () => feedbackApi.listTickets(),
  })
  const { data: repairsData } = useQuery({
    queryKey: ['customer-repairs-short'],
    queryFn: () => repairsApi.list({ page_size: 50 }),
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await feedbackApi.createTicket({
        repair_request: repairRequest || undefined,
        category,
        subject,
        description,
      })
      setSubject('')
      setDescription('')
      await queryClient.invalidateQueries({ queryKey: ['customer-tickets'] })
      toast({ title: 'Support ticket created', variant: 'success' })
    } catch (err) {
      toast({ title: 'Failed to create ticket', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  const tickets = ticketsData?.results ?? []
  const repairs = repairsData?.results ?? []

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Raise Support Ticket</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Related Repair (optional)</Label>
              <Select
                className="mt-1.5"
                value={repairRequest}
                onChange={(e) => setRepairRequest(e.target.value)}
              >
                <option value="">General Inquiry</option>
                {repairs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reference_code} — {r.device_name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Category</Label>
              <Select className="mt-1.5" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="DELAY">Repair Delay</option>
                <option value="QUOTATION">Quotation / Pricing</option>
                <option value="PAYMENT">Payment / Refund</option>
                <option value="QUALITY">Service Quality</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div>
              <Label>Subject</Label>
              <Input
                className="mt-1.5"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                className="mt-1.5"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-3">
        <h1 className="text-xl font-bold text-slate-900">Your Support Tickets</h1>
        {isLoading ? (
          <Skeleton className="h-48" />
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No support tickets"
            description="Raise a ticket on the left if you need help with any repair or billing question."
          />
        ) : (
          tickets.map((t) => (
            <Card key={t.id}>
              <CardContent className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{t.ticket_code}</span>
                    <Badge
                      variant={
                        t.status === 'RESOLVED' || t.status === 'CLOSED'
                          ? 'success'
                          : t.status === 'IN_PROGRESS'
                            ? 'info'
                            : 'warning'
                      }
                    >
                      {t.status}
                    </Badge>
                  </div>
                  <span className="text-xs text-slate-400">{formatDateTime(t.created_at)}</span>
                </div>
                <p className="font-semibold text-slate-900">{t.subject}</p>
                <p className="text-sm text-slate-600">{t.description}</p>
                {t.admin_response && (
                  <div className="rounded-lg bg-blue-50 p-3 text-xs text-blue-900">
                    <strong>Support Response:</strong> {t.admin_response}
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
