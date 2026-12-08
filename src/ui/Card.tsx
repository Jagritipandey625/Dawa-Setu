import type { ReactNode } from 'react'

/** The core unit of every screen: one card per medicine (PLAN §8). */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-grey-tint bg-white p-4 ${className}`}>
      {children}
    </section>
  )
}
