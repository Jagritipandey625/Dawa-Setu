import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './icons'

export type ButtonVariant = 'primary' | 'secondary' | 'danger'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-teal text-white border-teal',
  secondary: 'bg-white text-navy border-teal',
  danger: 'bg-white text-red border-red',
}

/**
 * One primary action per screen, thumb-reachable, at least 48 px tall (PLAN §8).
 * The label is passed in by the caller, which takes it from src/i18n.
 */
export function BigButton({
  children,
  variant = 'primary',
  icon,
  full = true,
  className = '',
  ...rest
}: {
  children: ReactNode
  variant?: ButtonVariant
  icon?: IconName
  full?: boolean
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-5 text-lg font-semibold
        disabled:opacity-50 ${VARIANTS[variant]} ${full ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon ? <Icon name={icon} className="shrink-0 text-[1.2em]" /> : null}
      <span>{children}</span>
    </button>
  )
}
