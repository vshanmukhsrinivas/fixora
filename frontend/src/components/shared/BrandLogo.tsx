import {
  siAcer,
  siApple,
  siAsus,
  siBosch,
  siDell,
  siGoogle,
  siHp,
  siLenovo,
  siLg,
  siMotorola,
  siOneplus,
  siPanasonic,
  siSamsung,
  siSony,
  siXiaomi,
  type SimpleIcon,
} from 'simple-icons'
import { useOptionalTheme, type ResolvedTheme } from '@/contexts/ThemeContext'
import { cn } from '@/lib/utils'

const BRAND_ICON_MAP: Record<string, SimpleIcon> = {
  apple: siApple,
  samsung: siSamsung,
  dell: siDell,
  hp: siHp,
  lenovo: siLenovo,
  sony: siSony,
  oneplus: siOneplus,
  lg: siLg,
  bosch: siBosch,
  panasonic: siPanasonic,
  xiaomi: siXiaomi,
  asus: siAsus,
  acer: siAcer,
  google: siGoogle,
  motorola: siMotorola,
}

const DARK_HEX_SET = new Set(['000000', '111111', '141414', '222222', '0F0F0F'])

// High-contrast theme-adapted hex overrides for brands whose primary hex blends into dark/warm surfaces
const DARK_THEME_HEX_OVERRIDES: Record<string, string> = {
  samsung: '#60A5FA',
  dell: '#38BDF8',
  hp: '#38BDF8',
  panasonic: '#60A5FA',
  lg: '#FB7185',
  bosch: '#F87171',
  lenovo: '#F87171',
  oneplus: '#FB7185',
  asus: '#38BDF8',
  acer: '#A3E635',
  xiaomi: '#FB923C',
  motorola: '#93C5FD',
}

function resolveBrandFill(key: string, defaultHex: string, theme: ResolvedTheme): string {
  const isMonochromeDark = DARK_HEX_SET.has(defaultHex.toUpperCase())
  if (theme === 'dark') {
    if (isMonochromeDark) return '#F8FAFC'
    return DARK_THEME_HEX_OVERRIDES[key] ?? `#${defaultHex}`
  }
  if (theme === 'warm') {
    if (isMonochromeDark) return '#3E2A1E'
    return `#${defaultHex}`
  }
  return isMonochromeDark ? '#0F172A' : `#${defaultHex}`
}

export function BrandLogo({
  slug,
  name,
  logoUrl,
  size = 20,
  className,
}: {
  slug?: string
  name: string
  logoUrl?: string
  size?: number
  className?: string
}) {
  const theme = useOptionalTheme()
  const key = (slug || name).toLowerCase().trim()

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        data-theme-mode={theme}
        style={{ width: size, height: size }}
        className={cn(
          'shrink-0 object-contain',
          theme === 'dark' && 'rounded bg-white/90 p-0.5',
          className,
        )}
      />
    )
  }

  const icon = BRAND_ICON_MAP[key]
  if (icon) {
    const fillColor = resolveBrandFill(key, icon.hex, theme)
    return (
      <svg
        role="img"
        aria-label={`${name} official logo`}
        data-theme-mode={theme}
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={cn('shrink-0 transition-colors', className)}
        fill={fillColor}
      >
        <path d={icon.path} />
      </svg>
    )
  }

  if (key === 'whirlpool') {
    return (
      <span
        aria-label="Whirlpool logo"
        data-theme-mode={theme}
        style={{ width: size, height: size }}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full border-2 border-amber-400 text-[9px] font-extrabold text-white',
          theme === 'dark' ? 'bg-blue-500' : theme === 'warm' ? 'bg-[#0C4A6E]' : 'bg-[#00529B]',
          className,
        )}
      >
        W
      </span>
    )
  }

  if (key === 'ifb') {
    return (
      <span
        aria-label="IFB logo"
        data-theme-mode={theme}
        className={cn(
          'inline-flex h-5 shrink-0 items-center justify-center rounded px-1.5 text-[10px] font-extrabold tracking-wider text-white',
          theme === 'dark' ? 'bg-sky-500' : theme === 'warm' ? 'bg-[#1D4ED8]' : 'bg-[#005CA9]',
          className,
        )}
      >
        IFB
      </span>
    )
  }

  return (
    <span
      aria-label={`${name} badge`}
      data-theme-mode={theme}
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
        theme === 'dark'
          ? 'bg-slate-700 text-slate-100'
          : theme === 'warm'
            ? 'bg-amber-200/80 text-amber-950'
            : 'bg-secondary text-foreground',
        className,
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </span>
  )
}
