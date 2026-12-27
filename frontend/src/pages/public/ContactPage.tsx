import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Mail, MapPin, Phone } from 'lucide-react'
import { feedbackApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Textarea } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'

import { isValidPhone, sanitizePhoneInput } from '@/lib/validation'

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  phone: z
    .string()
    .optional()
    .refine((v) => !v || v.trim() === '' || isValidPhone(v), {
      message: 'Enter a valid 10-digit phone number',
    }),
  subject: z.string().trim().min(3, 'Enter a subject'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters'),
})

type ContactForm = z.infer<typeof contactSchema>

export function ContactPage() {
  const { toast } = useToast()
  const [submitted, setSubmitted] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactForm>({ resolver: zodResolver(contactSchema) })

  const onSubmit = async (data: ContactForm) => {
    try {
      await feedbackApi.submitContact(data)
      setSubmitted(true)
      reset()
      toast({ title: 'Message sent', description: 'Our support team will reply shortly.', variant: 'success' })
    } catch (err) {
      toast({ title: 'Failed to send', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <h1 className="text-3xl font-bold text-slate-900">Contact Fixora</h1>
          <p className="text-sm text-slate-600">
            Have questions about a repair, corporate servicing, or spare parts? Reach out directly.
          </p>
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 text-blue-600" />
              <div>
                <p className="font-semibold">Support Email</p>
                <p className="text-slate-500">support@fixora.example.com</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-5 w-5 text-blue-600" />
              <div>
                <p className="font-semibold">Helpline</p>
                <p className="text-slate-500">+91 80 4567 8900</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 text-blue-600" />
              <div>
                <p className="font-semibold">Flagship Repair Hub</p>
                <p className="text-slate-500">42 MG Road, Indiranagar, Bengaluru 560001</p>
              </div>
            </div>
          </div>
        </div>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Send an Inquiry</CardTitle>
          </CardHeader>
          <CardContent>
            {submitted ? (
              <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
                Thank you! Your inquiry has been logged and our support desk will get back to you.
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Full Name</Label>
                    <Input className="mt-1.5" {...register('name')} />
                    {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
                  </div>
                  <div>
                    <Label>Email</Label>
                    <Input className="mt-1.5" type="email" {...register('email')} />
                    {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Phone (optional, 10 digits)</Label>
                    <Input
                      className="mt-1.5"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      {...register('phone', {
                        onChange: (e) => {
                          e.target.value = sanitizePhoneInput(e.target.value)
                        },
                      })}
                    />
                    {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
                  </div>
                  <div>
                    <Label>Subject</Label>
                    <Input className="mt-1.5" {...register('subject')} />
                    {errors.subject && <p className="mt-1 text-xs text-red-600">{errors.subject.message}</p>}
                  </div>
                </div>
                <div>
                  <Label>Message</Label>
                  <Textarea className="mt-1.5" {...register('message')} />
                  {errors.message && <p className="mt-1 text-xs text-red-600">{errors.message.message}</p>}
                </div>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Sending...' : 'Submit Message'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
