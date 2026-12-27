import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { paymentsApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { useToast } from '@/contexts/ToastContext'
import { formatCurrency, formatDateTime } from '@/lib/utils'

export function CustomerPaymentsPage() {
  const { toast } = useToast()
  const { data, isLoading } = useQuery({
    queryKey: ['customer-payments'],
    queryFn: () => paymentsApi.list(),
  })

  const payments = data?.results ?? []

  const handleDownload = async (invoiceId: string, invoiceNumber: string) => {
    try {
      const blob = await paymentsApi.downloadInvoiceBlob(invoiceId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoiceNumber}.html`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast({ title: 'Download failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Payments &amp; Invoices</h1>
        <p className="text-sm text-slate-500">View your verified payment transactions and download invoices.</p>
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : payments.length === 0 ? (
        <EmptyState
          title="No payments yet"
          description="Payments will appear here once you approve a quotation and complete checkout."
        />
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <Card key={p.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">
                      {p.repair_reference}
                    </span>
                    <Badge
                      variant={
                        p.status === 'SUCCESS'
                          ? 'success'
                          : p.status === 'FAILED'
                            ? 'danger'
                            : p.status === 'REFUNDED'
                              ? 'info'
                              : 'warning'
                      }
                    >
                      {p.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">{formatCurrency(p.amount)}</p>
                  <p className="text-xs text-slate-500">
                    {p.method} · Order {p.gateway_order_id} · {formatDateTime(p.paid_at || p.created_at)}
                  </p>
                </div>

                {p.invoice && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownload(p.invoice!.id, p.invoice!.invoice_number)}
                  >
                    <Download className="h-4 w-4" /> {p.invoice.invoice_number}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
