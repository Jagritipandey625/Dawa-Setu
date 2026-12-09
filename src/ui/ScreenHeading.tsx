import type { ReactNode } from 'react'
import { Icon, type IconName } from './icons'

export function ScreenHeading({ icon, title, children }: { icon: IconName; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="screen-heading">
      <span className="heading-icon"><Icon name={icon} /></span>
      <div className="min-w-0">
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  )
}
