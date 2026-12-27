import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { catalogApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToast } from '@/contexts/ToastContext'
import { formatCurrency } from '@/lib/utils'

export function AdminCatalogPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data: categories = [] } = useQuery({ queryKey: ['catalog-categories'], queryFn: catalogApi.listCategories })
  const { data: brands = [] } = useQuery({ queryKey: ['catalog-brands'], queryFn: () => catalogApi.listBrands() })
  const { data: serviceAreas = [] } = useQuery({ queryKey: ['catalog-areas'], queryFn: catalogApi.listServiceAreas })

  const [brandName, setBrandName] = useState('')
  const [areaCity, setAreaCity] = useState('')
  const [areaState, setAreaState] = useState('')
  const [areaPin, setAreaPin] = useState('')

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await catalogApi.createBrand({
        name: brandName,
        slug: brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      })
      setBrandName('')
      await queryClient.invalidateQueries({ queryKey: ['catalog-brands'] })
      toast({ title: 'Brand added', variant: 'success' })
    } catch (err) {
      toast({ title: 'Error', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleAddArea = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await catalogApi.createServiceArea({
        city: areaCity,
        state: areaState,
        postal_code: areaPin,
        is_doorstep_supported: true,
        is_onsite_supported: false,
        is_active: true,
      })
      setAreaCity('')
      setAreaState('')
      setAreaPin('')
      await queryClient.invalidateQueries({ queryKey: ['catalog-areas'] })
      toast({ title: 'Service area added', variant: 'success' })
    } catch (err) {
      toast({ title: 'Error', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Device Catalogue &amp; Service Areas</h1>

      <Card>
        <CardHeader><CardTitle>Device Categories ({categories.length})</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => (
            <div key={c.id} className="rounded-xl border p-3.5 text-sm">
              <p className="font-semibold text-slate-900">{c.name}</p>
              <p className="mt-1 text-xs text-slate-500">
                {c.suggested_issues.length} issues · {c.starting_price ? `From ${formatCurrency(c.starting_price)}` : 'Quote based'}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Supported Brands ({brands.length})</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {brands.map((b) => (
                <Badge key={b.id} variant="neutral">{b.name}</Badge>
              ))}
            </div>
            <form onSubmit={handleAddBrand} className="flex gap-2 border-t pt-4">
              <Input
                placeholder="New brand (e.g. Asus)"
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
              />
              <Button type="submit">Add Brand</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Serviceable Postal Codes ({serviceAreas.length})</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {serviceAreas.map((a) => (
                <Badge key={a.id} variant="info">
                  {a.postal_code} ({a.city})
                </Badge>
              ))}
            </div>
            <form onSubmit={handleAddArea} className="grid gap-2 border-t pt-4 sm:grid-cols-4">
              <Input placeholder="City" required value={areaCity} onChange={(e) => setAreaCity(e.target.value)} />
              <Input placeholder="State" required value={areaState} onChange={(e) => setAreaState(e.target.value)} />
              <Input placeholder="Postal Code" required value={areaPin} onChange={(e) => setAreaPin(e.target.value)} />
              <Button type="submit">Add</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
