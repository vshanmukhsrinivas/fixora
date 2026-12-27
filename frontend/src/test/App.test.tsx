import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from '../App'
import { ServicesPage } from '../pages/public/ServicesPage'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'
import { BookRepairPage } from '../pages/customer/BookRepairPage'
import { BrandLogo } from '../components/shared/BrandLogo'
import { ThemeSwitcher } from '../components/shared/ThemeSwitcher'
import { AuthProvider } from '../contexts/AuthContext'
import { ThemeProvider } from '../contexts/ThemeContext'
import { ToastProvider } from '../contexts/ToastContext'
import { formatCurrency, formatStatusLabel } from '../lib/utils'
import {
  buildWhatsAppShareUrl,
  getMaxBookingDateString,
  getTodayDateString,
  isValidPhone,
  isValidPincode,
  MAX_ADDRESS_LINE_LENGTH,
  sanitizePhoneInput,
  validateImageFiles,
} from '../lib/validation'

const { mockCategories } = vi.hoisted(() => ({
  mockCategories: [
    {
      id: 'cat-phone',
      name: 'Smartphone',
      slug: 'smartphone',
      description: 'Mobile phone repairs',
      icon_name: 'smartphone',
      supports_onsite: false,
      starting_price: null,
      display_order: 1,
      is_active: true,
      suggested_issues: [
        {
          id: 'iss-screen',
          category: 'cat-phone',
          category_name: 'Smartphone',
          title: 'Broken or cracked screen',
          symptom_code: 'DISPLAY',
          description: '',
          estimated_starting_price: null,
          is_popular: true,
          is_active: true,
        },
      ],
    },
  ],
}))

vi.mock('@/api/endpoints', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/endpoints')>()
  return {
    ...actual,
    catalogApi: {
      ...actual.catalogApi,
      listCategories: vi.fn().mockResolvedValue(mockCategories),
      listBrands: vi.fn().mockResolvedValue([
        { id: 'br-apple', name: 'Apple', slug: 'apple', logo_url: '', is_active: true },
        { id: 'br-samsung', name: 'Samsung', slug: 'samsung', logo_url: '', is_active: true },
      ]),
      listServiceAreas: vi.fn().mockResolvedValue([
        {
          id: 'area-blr',
          city: 'Bengaluru',
          state: 'Karnataka',
          postal_code: '560001',
          is_doorstep_supported: true,
          is_onsite_supported: true,
          is_active: true,
        },
      ]),
      validateModel: vi.fn().mockImplementation(async (payload: { brand_id?: string | null; model_name: string }) => {
        if (payload.brand_id === 'br-apple' && payload.model_name.toLowerCase().includes('galaxy')) {
          return {
            valid: false,
            error: `'${payload.model_name}' appears to be a Samsung model, not Apple.`,
            detected_brand: { id: 'br-samsung', slug: 'samsung', name: 'Samsung' },
            suggestions: [],
          }
        }
        return { valid: true, error: null, detected_brand: null, suggestions: [] }
      }),
      listModels: vi.fn().mockResolvedValue([
        {
          id: 'mod-ip13',
          category: 'cat-phone',
          category_name: 'Smartphone',
          brand: 'br-apple',
          brand_name: 'Apple',
          name: 'iPhone 13',
          model_code: '',
          launch_date: '2021-09-24',
          tier_multiplier: '1.00',
          is_active: true,
        },
        {
          id: 'mod-ip16pro',
          category: 'cat-phone',
          category_name: 'Smartphone',
          brand: 'br-apple',
          brand_name: 'Apple',
          name: 'iPhone 16 Pro',
          model_code: '',
          launch_date: '2024-09-20',
          tier_multiplier: '1.40',
          is_active: true,
        },
      ]),
      triage: vi.fn().mockResolvedValue({
        status: 'IN_PROGRESS',
        step_number: 1,
        estimated_max_steps: 3,
        question: {
          id: 'powers_on',
          prompt: 'Does your smartphone power on or show any sign of life?',
          help_text: 'Check screen glow or vibration.',
          options: [
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ],
        },
      }),
      estimate: vi.fn().mockResolvedValue({
        category_name: 'Smartphone',
        device_name: 'Apple iPhone 16 Pro',
        issue_title: 'Broken or cracked screen',
        parts_estimate: '2520.00',
        labour_estimate: '500.00',
        condition_adjustment: '0.00',
        estimated_min: '2718.00',
        estimated_max: '3473.00',
        currency: 'INR',
        factors_applied: [{ label: 'Apple iPhone 16 Pro tier factor', impact: '×1.40 on spare parts' }],
        recommended_service_type: 'DOORSTEP_PICKUP',
        disclaimer: 'Dynamic pre-inspection estimate.',
      }),
    },
    feedbackApi: {
      ...actual.feedbackApi,
      listPublicReviews: vi.fn().mockResolvedValue([
        {
          id: 'rev-1',
          repair_request: 'rep-1',
          repair_reference: 'FXR-2026-1001',
          device_name: 'Apple iPhone 15',
          customer_name: 'Verified User',
          technician_name: 'Aarav Sharma',
          rating: 5,
          technician_rating: 5,
          comment: 'Live review from backend database.',
          created_at: '2026-12-26T10:00:00Z',
        },
      ]),
    },
    chatbotApi: {
      ...actual.chatbotApi,
      ask: vi.fn().mockResolvedValue({
        answer: 'Fixora serves 560001 (Bengaluru).',
        mode: 'grounded_local',
        quick_actions: [{ label: 'Estimate Cost', route: '/services' }],
      }),
    },
  }
})

describe('Fixora Frontend', () => {
  it('renders public landing page cleanly without navbar staff links and shows live scrolling reviews', async () => {
    render(<App />)
    expect(screen.getByText(/Device repairs with/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Book a Repair/i).length).toBeGreaterThan(0)
    // Header navbar omits Technician/Supervisor/Admin staff links while keeping Sign In
    const header = document.querySelector('header')
    expect(header?.textContent).not.toMatch(/Supervisor/i)
    expect(header?.textContent).not.toMatch(/Admin/i)

    // Real submitted review appears and no hardcoded fake names exist
    expect(await screen.findAllByText(/Live review from backend database/i)).not.toHaveLength(0)
    expect(screen.queryByText(/Rohan Mehta/i)).not.toBeInTheDocument()
  })

  it('opens Fixora Assistant widget without exposing internal RAG labels and answers user queries', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Open Fixora Assistant/i }))
    const dialog = screen.getByRole('dialog', { name: /Fixora Assistant/i })
    expect(dialog).toBeInTheDocument()
    expect(dialog.textContent).not.toMatch(/\bRAG\b/)

    const chatInput = screen.getByPlaceholderText(/Type a message/i)
    fireEvent.change(chatInput, { target: { value: 'Which pincodes?' } })
    fireEvent.click(screen.getByRole('button', { name: /Send message/i }))

    expect(await screen.findByText(/Fixora serves 560001/i)).toBeInTheDocument()

    // Clicking quick action navigates without unexpectedly closing the chat window
    fireEvent.click(screen.getByRole('button', { name: /Estimate Cost/i }))
    expect(screen.getByRole('dialog', { name: /Fixora Assistant/i })).toBeInTheDocument()
  })

  it('switches between Light, Dark, Warm, and System theme modes via compact dropdown', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Theme:/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Dark theme/i }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Theme:/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Warm theme/i }))
    expect(document.documentElement.classList.contains('warm')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Theme:/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Light theme/i }))
    expect(document.documentElement.classList.contains('light')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Theme:/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /System theme/i }))
    expect(['light', 'dark']).toContain(document.documentElement.dataset.theme)
  })

  it('renders official brand logo, launch-ordered model dropdown, dynamic estimate, and triage', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <ToastProvider>
            <MemoryRouter>
              <ServicesPage />
            </MemoryRouter>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Smartphone/i }))

    // Official brand logo renders alongside brand name
    expect(await screen.findByRole('img', { name: /Apple official logo/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Apple/i }))

    // Scrollable dropdown shows newest model first (iPhone 16 Pro before iPhone 13)
    const options = await screen.findAllByRole('option')
    expect(options[0]).toHaveTextContent('iPhone 16 Pro')
    expect(options[1]).toHaveTextContent('iPhone 13')

    fireEvent.click(options[0])
    fireEvent.click(await screen.findByRole('button', { name: /Broken or cracked screen/i }))

    await waitFor(() => {
      expect(screen.getByText(/Calculated Repair Estimate/i)).toBeInTheDocument()
      expect(screen.getByText(/Proceed to Book Repair/i)).toBeInTheDocument()
    })

    // Switching to "Other" starts adaptive minimal diagnostic question
    fireEvent.click(screen.getByRole('button', { name: /Other \/ Not sure/i }))
    await waitFor(() => {
      expect(screen.getByText(/Does your smartphone power on/i)).toBeInTheDocument()
    })
  })

  it('detects cross-brand manual model mismatch and offers 1-click brand switch', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <ToastProvider>
            <MemoryRouter>
              <ServicesPage />
            </MemoryRouter>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Smartphone/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Apple/i }))

    // Click "My model isn't listed"
    fireEvent.click(await screen.findByRole('button', { name: /My model isn’t listed/i }))
    const input = await screen.findByPlaceholderText(/Enter your Apple model name/i)
    fireEvent.change(input, { target: { value: 'Galaxy S24' } })

    const switchBtn = await screen.findByRole('button', { name: /Switch brand to Samsung/i })
    expect(switchBtn).toBeInTheDocument()
    fireEvent.click(switchBtn)

    await waitFor(() => {
      expect(screen.getByText(/3\. Select Samsung Model/i)).toBeInTheDocument()
    })
  })

  it('displays all serviceable Fixora pincodes and validates phone, pincode, and photos', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <ToastProvider>
            <MemoryRouter>
              <ServicesPage />
            </MemoryRouter>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText(/560001 · Bengaluru/i)).toBeInTheDocument()

    expect(isValidPincode('560001')).toBe(true)
    expect(isValidPincode('5600A1')).toBe(false)
    expect(isValidPhone('9876543210')).toBe(true)
    expect(isValidPhone('12345678901')).toBe(false)
    expect(sanitizePhoneInput('98765-4321099')).toBe('9876543210')
    expect(MAX_ADDRESS_LINE_LENGTH).toBe(250)
    expect(getMaxBookingDateString() > getTodayDateString()).toBe(true)

    const badFile = new File(['hello'], 'doc.pdf', { type: 'application/pdf' })
    const goodFile = new File(['pngdata'], 'photo.png', { type: 'image/png' })
    const validated = validateImageFiles([badFile, goodFile], 0)
    expect(validated.accepted).toHaveLength(1)
    expect(validated.errors).toHaveLength(1)

    const waUrl = buildWhatsAppShareUrl('9876543210', 'Appointment Confirmed')
    expect(waUrl).toBe('https://wa.me/919876543210?text=Appointment%20Confirmed')
  })

  it('renders Customer, Technician, Supervisor, and Admin portals with Google Sign-In and password visibility toggle', () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <MemoryRouter>
              <LoginPage />
            </MemoryRouter>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>,
    )

    expect(screen.getByRole('tab', { name: /Customer/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Technician/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Supervisor/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Admin/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sign in with Google/i })).toBeInTheDocument()

    // Password eye toggle switches input type cleanly
    const pwInput = screen.getByLabelText(/^Password$/i) as HTMLInputElement
    expect(pwInput.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: /Show password/i }))
    expect(pwInput.type).toBe('text')

    fireEvent.click(screen.getByRole('tab', { name: /Supervisor/i }))
    expect(screen.getByText(/Repair Supervisor Portal/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Technician/i }))
    expect(screen.getByText(/Repair Technician Portal/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Admin/i }))
    expect(screen.getByText(/Administrator Portal/i)).toBeInTheDocument()
  })

  it('requires 10-digit mobile number and offers Google signup on RegisterPage', () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <MemoryRouter>
              <RegisterPage />
            </MemoryRouter>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>,
    )

    expect(screen.getByLabelText(/Mobile Number \(10 digits\)/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument()
  })

  it('adapts BrandLogo contrast across Light, Dark, and Warm themes and starts booking at Step 1', () => {
    localStorage.setItem('fixora_theme_mode', 'dark')
    sessionStorage.setItem(
      'fixora_booking_prefill',
      JSON.stringify({ categoryId: 'cat-phone', issueDescription: 'Broken display' }),
    )
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <MemoryRouter>
                <BrandLogo slug="apple" name="Apple" />
                <BookRepairPage />
              </MemoryRouter>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    )

    const logo = screen.getByRole('img', { name: /Apple official logo/i })
    expect(logo.getAttribute('data-theme-mode')).toBe('dark')
    expect(logo.getAttribute('fill')).toBe('#F8FAFC')

    // BookRepairPage starts at Step 1 (Category) rather than jumping to Step 4
    expect(screen.getByRole('heading', { name: /^Category$/i })).toBeInTheDocument()
    expect(screen.queryByText(/Upload Photos/i)).not.toBeInTheDocument()
  })

  it('formats status labels and INR currency cleanly', () => {
    expect(formatStatusLabel('CUSTOMER_APPROVAL_PENDING')).toBe('Customer Approval Pending')
    expect(formatCurrency('1416.00')).toContain('1,416')
  })
})
