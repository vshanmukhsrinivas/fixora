import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { catalogApi, techniciansApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { Input, Label, PasswordInput } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'

export function AdminTechniciansPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [yearsExp, setYearsExp] = useState('2')
  const [skillIds, setSkillIds] = useState<string[]>([])
  const [creating, setCreating] = useState(false)

  const { data: techData, isLoading } = useQuery({
    queryKey: ['admin-technicians'],
    queryFn: () => techniciansApi.list(),
  })
  const { data: categories = [] } = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: catalogApi.listCategories,
  })

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      await techniciansApi.create({
        full_name: fullName,
        email,
        phone,
        password,
        years_experience: Number(yearsExp) || 1,
        skill_ids: skillIds,
      })
      setFullName('')
      setEmail('')
      setPhone('')
      setPassword('')
      setSkillIds([])
      await queryClient.invalidateQueries({ queryKey: ['admin-technicians'] })
      toast({ title: 'Technician account created', variant: 'success' })
    } catch (err) {
      toast({ title: 'Failed to create technician', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setCreating(false)
    }
  }

  const handleDeactivate = async (id: string) => {
    try {
      await techniciansApi.deactivate(id)
      await queryClient.invalidateQueries({ queryKey: ['admin-technicians'] })
      toast({ title: 'Technician deactivated', variant: 'success' })
    } catch (err) {
      toast({ title: 'Action failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const technicians = techData?.results ?? []

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Onboard Technician</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <Label>Full Name</Label>
              <Input className="mt-1" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <Label>Email</Label>
              <Input className="mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <Label>Phone</Label>
              <Input className="mt-1" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <Label>Initial Password</Label>
              <div className="mt-1">
                <PasswordInput minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Years of Experience</Label>
              <Input className="mt-1" type="number" min={0} value={yearsExp} onChange={(e) => setYearsExp(e.target.value)} />
            </div>
            <div>
              <Label>Category Skills</Label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {categories.map((c) => {
                  const active = skillIds.includes(c.id)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSkillIds((prev) => (active ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                      }
                      className={`rounded-full border px-2.5 py-1 text-xs ${
                        active ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {c.name}
                    </button>
                  )
                })}
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={creating}>
              {creating ? 'Creating...' : 'Create Technician'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-3">
        <h1 className="text-xl font-bold text-slate-900">Technician Roster ({technicians.length})</h1>
        {isLoading ? (
          <Skeleton className="h-48" />
        ) : (
          technicians.map((t) => (
            <Card key={t.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{t.employee_code}</span>
                    <Badge variant={t.is_active ? (t.is_available ? 'success' : 'warning') : 'danger'}>
                      {!t.is_active ? 'Deactivated' : t.is_available ? 'Available' : 'Busy/Paused'}
                    </Badge>
                  </div>
                  <p className="mt-1 font-semibold text-slate-900">{t.full_name}</p>
                  <p className="text-xs text-slate-500">
                    {t.email} · {t.years_experience} yrs exp · Active Jobs: {t.active_jobs_count}/{t.max_concurrent_jobs}
                  </p>
                  {t.skills.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {t.skills.map((s) => (
                        <Badge key={s.id} variant="neutral">{s.name}</Badge>
                      ))}
                    </div>
                  )}
                </div>
                {t.is_active && (
                  <Button size="sm" variant="destructive" onClick={() => handleDeactivate(t.id)}>
                    Deactivate
                  </Button>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
