import { Icon } from './icons'
import { useT } from './lang'

/** Linked from every screen: what the AI does, what the data is, and what is demo (S8). */
export function Footer({ className = '' }: { className?: string }) {
  const tr = useT()
  return (
    <footer className={`p-4 text-center ${className}`}>
      <a
        href="#about"
        className="inline-flex min-h-12 items-center gap-2 text-base font-semibold text-navy underline"
      >
        <Icon name="info" className="text-lg" />
        {tr('footer.about')}
      </a>
    </footer>
  )
}
