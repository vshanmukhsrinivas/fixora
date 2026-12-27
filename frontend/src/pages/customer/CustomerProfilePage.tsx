import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { authApi, catalogApi, customerApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { isValidPhone, isValidPincode, MAX_ADDRESS_LINE_LENGTH, normalizePhone, sanitizePhoneInput } from '@/lib/validation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, PasswordInput, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'

export function CustomerProfilePage() {
  const { refreshUser } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data: profile } = useQuery({
    queryKey: ['customer-profile'],
    queryFn: customerApi.getProfile,
  })
  const { data: addresses = [] } = useQuery({
    queryKey: ['customer-addresses'],
    queryFn: customerApi.listAddresses,
  })
  const { data: serviceAreas = [] } = useQuery({
    queryKey: ['catalog-service-areas'],
    queryFn: catalogApi.listServiceAreas,
  })

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [contactMethod, setContactMethod] = useState<'EMAIL' | 'PHONE' | 'WHATSAPP'>('EMAIL')
  const [savingProfile, setSavingProfile] = useState(false)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipient_name: '',
    phone: '',
    line1: '',
    line2: '',
    landmark: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '',
    is_default: false,
  })

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name)
      setPhone(normalizePhone(profile.phone).slice(0, 10))
      setContactMethod(profile.preferred_contact_method)
    }
  }, [profile])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      await customerApi.updateProfile({
        full_name: fullName,
        phone,
        preferred_contact_method: contactMethod,
      })
      await refreshUser()
      toast({ title: 'Profile updated', variant: 'success' })
    } catch (err) {
      toast({ title: 'Update failed', description: extractApiErrorMessage(err), variant: 'error' })
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await authApi.changePassword({ old_password: oldPassword, new_password: newPassword })
      setOldPassword('')
      setNewPassword('')
      toast({ title: 'Password updated', variant: 'success' })
    } catch (err) {
      toast({ title: 'Password change failed', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidPhone(addrForm.phone)) {
      toast({ title: 'Invalid phone', description: 'Enter a valid 10–15 digit phone number.', variant: 'error' })
      return
    }
    if (!isValidPincode(addrForm.postal_code)) {
      toast({ title: 'Invalid pincode', description: 'Enter a valid 6-digit pincode.', variant: 'error' })
      return
    }
    try {
      await customerApi.createAddress(addrForm)
      setAddrForm({
        label: 'Home',
        recipient_name: '',
        phone: '',
        line1: '',
        line2: '',
        landmark: '',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '',
        is_default: false,
      })
      await queryClient.invalidateQueries({ queryKey: ['customer-addresses'] })
      toast({ title: 'Address added', variant: 'success' })
    } catch (err) {
      toast({ title: 'Could not add address', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  const handleDeleteAddress = async (id: string) => {
    try {
      await customerApi.deleteAddress(id)
      await queryClient.invalidateQueries({ queryKey: ['customer-addresses'] })
      toast({ title: 'Address removed', variant: 'success' })
    } catch (err) {
      toast({ title: 'Could not delete address', description: extractApiErrorMessage(err), variant: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Profile &amp; Saved Addresses</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <Label>Email</Label>
                <Input className="mt-1.5 bg-slate-50" value={profile?.email ?? ''} disabled />
              </div>
              <div>
                <Label>Full Name</Label>
                <Input className="mt-1.5" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <Label>Phone (10 digits)</Label>
                <Input
                  className="mt-1.5"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                />
              </div>
              <div>
                <Label>Preferred Contact Method</Label>
                <Select
                  className="mt-1.5"
                  value={contactMethod}
                  onChange={(e) => setContactMethod(e.target.value as 'EMAIL' | 'PHONE' | 'WHATSAPP')}
                >
                  <option value="EMAIL">Email</option>
                  <option value="PHONE">Phone</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </Select>
              </div>
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <Label>Current Password</Label>
                <div className="mt-1.5">
                  <PasswordInput
                    required
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label>New Password</Label>
                <div className="mt-1.5">
                  <PasswordInput
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" variant="outline">Update Password</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Saved Addresses</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start justify-between rounded-xl border p-4">
                <div className="text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{a.label}</span>
                    {a.is_default && <Badge variant="info">Default</Badge>}
                  </div>
                  <p className="mt-1 text-slate-700">{a.recipient_name} · {a.phone}</p>
                  <p className="text-xs text-slate-500">
                    {a.line1}, {a.city}, {a.state} - {a.postal_code}
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => handleDeleteAddress(a.id)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="grid gap-3 border-t pt-4 sm:grid-cols-3">
            <Input
              placeholder="Label (Home / Office)"
              required
              value={addrForm.label}
              onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
            />
            <Input
              placeholder="Recipient Name"
              required
              value={addrForm.recipient_name}
              onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })}
            />
            <Input
              placeholder="10-digit Mobile Number"
              inputMode="numeric"
              maxLength={10}
              required
              value={addrForm.phone}
              onChange={(e) => setAddrForm({ ...addrForm, phone: sanitizePhoneInput(e.target.value) })}
            />
            <Select
              required
              value={addrForm.postal_code}
              onChange={(e) => {
                const selectedArea = serviceAreas.find((a) => a.postal_code === e.target.value)
                setAddrForm({
                  ...addrForm,
                  postal_code: e.target.value,
                  city: selectedArea ? selectedArea.city : addrForm.city,
                  state: selectedArea ? selectedArea.state : addrForm.state,
                })
              }}
            >
              <option value="">Select Serviceable Pincode...</option>
              {serviceAreas.map((area) => (
                <option key={area.id} value={area.postal_code}>
                  {area.postal_code} — {area.city}, {area.state}
                </option>
              ))}
            </Select>
            <div className="sm:col-span-3 space-y-1">
              <Input
                placeholder="Street Address Line 1 (max 250 characters)"
                maxLength={MAX_ADDRESS_LINE_LENGTH}
                required
                value={addrForm.line1}
                onChange={(e) =>
                  setAddrForm({
                    ...addrForm,
                    line1: e.target.value.slice(0, MAX_ADDRESS_LINE_LENGTH),
                  })
                }
              />
              <p
                className={`text-right text-[11px] ${
                  MAX_ADDRESS_LINE_LENGTH - addrForm.line1.length < 30
                    ? 'font-medium text-amber-600'
                    : 'text-slate-500'
                }`}
              >
                {MAX_ADDRESS_LINE_LENGTH - addrForm.line1.length} / {MAX_ADDRESS_LINE_LENGTH} characters remaining
              </p>
            </div>
            <Input
              placeholder="City"
              required
              value={addrForm.city}
              onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
            />
            <Input
              placeholder="State"
              required
              value={addrForm.state}
              onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
            />
            <Button type="submit">Add Address</Button>
          </form>
          {serviceAreas.length > 0 && (
            <p className="text-xs text-slate-500">
              Serviceable Fixora pincodes:{' '}
              {serviceAreas.map((a) => `${a.postal_code} (${a.city})`).join(' · ')}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
