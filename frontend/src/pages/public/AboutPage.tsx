import { ShieldCheck, Target, Workflow } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-14 sm:px-6 lg:px-8">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">About Fixora</h1>
        <p className="text-base leading-relaxed text-slate-600">
          Traditional electronics repair often forces customers to drop off devices without clear
          visibility into root-cause diagnosis, spare part pricing, or repair completion timelines.
          Fixora replaces informal handoffs with an auditable, approval-first digital workflow.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <Target className="h-7 w-7 text-blue-600" />
            <CardTitle className="pt-2">Our Mission</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            Make gadget repair transparent, reliable, and stress-free for every household and
            student.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Workflow className="h-7 w-7 text-blue-600" />
            <CardTitle className="pt-2">Approval-First Workflow</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            Technicians inspect and submit itemized quotations. Repairs never begin without
            explicit customer approval.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <ShieldCheck className="h-7 w-7 text-blue-600" />
            <CardTitle className="pt-2">Service Guarantees</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            Quality-checked repairs, versioned quotation history, and server-verified payment
            receipts.
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
