import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { paymentsApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatCurrency, formatDateTime } from '@/lib/utils'

export function AdminPaymentsPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [reasons, setReasons] = useState<Record<string, string>>({})

  const { data, isLoading } = useQuery({
    queryKey: ['admin-payments'],
    queryFn: () => paymentsApi.list(),
  })

  const handleRefund = async (paymentId: string) => {
    const reason = (reasons[paymentId] || '').trim()
    if (reason.length < 3) {
      toast({ title: 'Enter a refund reason (min 3 chars)', variant: 'error' })
      return
    }
    try {
      await paymentsApi.refund(paymentId, reason)
      await queryClient.invalidateQueries({ queryKey: ['admin-payments'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] })
      toast({ title: 'Refund processed', variant: 'success' })
    } catch (err) {
      toast({ title: 'Refund failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const payments = data?.results ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Payments &amp; Refunds</h1>
        <p className="text-sm text-slate-500">Audit transactions, invoices, and initiate refunds when needed.</p>
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : payments.length === 0 ? (
        <EmptyState title="No payment records" description="Customer payments will appear here." />
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <Card key={p.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{p.repair_reference}</span>
                    <Badge
                      variant={
                        p.status === 'SUCCESS'
                          ? 'success'
                          : p.status === 'REFUNDED'
                            ? 'info'
                            : p.status === 'FAILED'
                              ? 'danger'
                              : 'warning'
                      }
                    >
                      {p.status}
                    </Badge>
                  </div>
                  <p className="mt-1 font-bold text-slate-900">
                    {formatCurrency(p.amount)} · {p.customer_email}
                  </p>
                  <p className="text-xs text-slate-500">
                    Order: {p.gateway_order_id} · {formatDateTime(p.paid_at || p.created_at)}
                  </p>
                </div>

                {p.status === 'SUCCESS' && (
                  <div className="flex items-center gap-2">
                    <Input
                      className="w-52"
                      placeholder="Refund reason..."
                      value={reasons[p.id] ?? ''}
                      onChange={(e) => setReasons((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    />
                    <Button size="sm" variant="destructive" onClick={() => handleRefund(p.id)}>
                      Issue Refund
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
