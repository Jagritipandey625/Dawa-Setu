import type { ReactNode } from 'react'
import { AppShell, ScreenHeading, BigButton, Icon, useT } from '../ui'
import './informationPages.css'
import './sourceDirectory.css'

/**
 * S8 About AI, data & what is real (#26) — our Responsible AI evidence.
 * Everything claimed here is something the code actually does; every source carries its date
 * and a real/demo label straight from the bundle's meta.json.
 */

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="data-topic">
      <summary>{title}<Icon name="arrow" /></summary>
      <div className="data-topic-body">{children}</div>
    </details>
  )
}

function Bullets({ items, icon }: { items: string[]; icon: 'check' | 'cross' | 'info' }) {
  const tone = icon === 'cross' ? 'text-red' : icon === 'check' ? 'text-teal' : 'text-navy'
  return (
    <ul className="flex flex-col gap-2">
      {items.map((text) => (
        <li key={text} className="flex items-start gap-2 text-base">
          <Icon name={icon} className={`mt-1 shrink-0 ${tone}`} />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  )
}

export default function About() {
  const tr = useT()

  return (
    <AppShell>
      <main className="flex flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="info" title={tr('about.title')} />

        <div className="about-boundaries">
          <section>
            <h2>{tr('about.aiDoes')}</h2>
            <Bullets
              icon="check"
              items={[tr('about.aiDoes1'), tr('about.aiDoes2'), tr('about.aiDoes3')]}
            />
          </section>

          <section>
            <h2>{tr('about.aiNever')}</h2>
            <Bullets
              icon="cross"
              items={[tr('about.aiNever1'), tr('about.aiNever2'), tr('about.aiNever3')]}
            />
          </section>
        </div>

        <div className="data-topics">
          <Topic title={tr('about.gates')}>
            <Bullets icon="info" items={[tr('about.gate1'), tr('about.gate2')]} />
          </Topic>

          <Topic title={tr('about.howBadge')}>
            <Bullets
              icon="info"
              items={[tr('about.howBadge1'), tr('about.howBadge2'), tr('about.howBadge3')]}
            />
          </Topic>

          <Topic title={tr('about.privacy')}>
            <Bullets
              icon="check"
              items={[tr('about.privacy1'), tr('about.privacy2'), tr('about.privacy3')]}
            />
          </Topic>
          <Topic title={tr('about.limits')}>
            <Bullets
              icon="info"
              items={[tr('about.limit1'), tr('about.limit2'), tr('about.limit3')]}
            />
          </Topic>
        </div>
        <a href="#sources" className="about-directory-link">
          <Icon name="document" />
          <span>{tr('sourceDirectory.browse')}</span>
          <Icon name="arrow" />
        </a>

        <div className="mt-auto">
          <BigButton
            variant="secondary"
            // Close About and return to wherever the patient was — never reset their journey.
            onClick={() => {
              window.location.hash = ''
            }}
          >
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
