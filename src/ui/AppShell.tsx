import type { ReactNode } from 'react'

/**
 * Layout for every screen (PLAN §8). The app is built for a 360x740 phone; on a desktop
 * browser the patient screens stay in a centred phone-width column rather than stretching
 * edge to edge. The department radar passes `wide` and uses the full width (#27).
 */
export function AppShell({
  children,
  wide = false,
  className = '',
}: {
  children: ReactNode
  wide?: boolean
  className?: string
}) {
  return (
    <div className="min-h-dvh bg-light">
      <div
        className={`mx-auto flex min-h-dvh w-full flex-col bg-light ${wide ? '' : 'max-w-phone'} ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
