import type { ReactNode } from 'react'
import { useSession } from '../store'
import { AppShell, BigButton, Card, DemoRibbon, Icon, SourceChip, useT } from '../ui'
import { useBundle } from './useBundle'

/**
 * S8 About AI, data & what is real (#26) — our Responsible AI evidence.
 * Everything claimed here is something the code actually does; every source carries its date
 * and a real/demo label straight from the bundle's meta.json.
 */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </Card>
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
  const { bundle } = useBundle()
  const setStep = useSession((s) => s.setStep)

  const kindLabel: Record<string, string> = {
    real: tr('about.kindReal'),
    demo: tr('about.kindDemo'),
    derived: tr('about.kindDerived'),
  }

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('about.title')}</h1>

        <Section title={tr('about.aiDoes')}>
          <Bullets
            icon="check"
            items={[tr('about.aiDoes1'), tr('about.aiDoes2'), tr('about.aiDoes3')]}
          />
        </Section>

        <Section title={tr('about.aiNever')}>
          <Bullets
            icon="cross"
            items={[tr('about.aiNever1'), tr('about.aiNever2'), tr('about.aiNever3')]}
          />
        </Section>

        <Section title={tr('about.gates')}>
          <Bullets icon="info" items={[tr('about.gate1'), tr('about.gate2')]} />
        </Section>

        <Section title={tr('about.howBadge')}>
          <Bullets
            icon="info"
            items={[tr('about.howBadge1'), tr('about.howBadge2'), tr('about.howBadge3')]}
          />
        </Section>

        <Section title={tr('about.sources')}>
          {bundle ? (
            <>
              <p className="text-sm text-grey">
                {tr('about.dataAsOf', { date: bundle.meta.dataAsOf })}
              </p>
              <ul className="flex flex-col gap-3">
                {bundle.meta.files.map((file) => (
                  <li key={file.name} className="border-t border-grey-tint pt-2">
                    <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
                      {file.name}
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-xs font-bold ${
                          file.kind === 'demo'
                            ? 'border-amber bg-amber-tint'
                            : 'border-teal bg-teal-tint'
                        }`}
                      >
                        {kindLabel[file.kind] ?? file.kind}
                      </span>
                    </p>
                    <p className="mt-1 flex flex-wrap gap-2">
                      {file.sources.map((source) => (
                        <SourceChip
                          key={source.id}
                          source={{
                            id: source.id,
                            label: source.name,
                            date: source.date,
                            url: source.url ?? undefined,
                            demo: file.kind === 'demo',
                          }}
                        />
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-base text-grey">{tr('common.loading')}</p>
          )}
        </Section>

        <Section title={tr('about.privacy')}>
          <Bullets
            icon="check"
            items={[tr('about.privacy1'), tr('about.privacy2'), tr('about.privacy3')]}
          />
        </Section>

        <Section title={tr('about.limits')}>
          <Bullets
            icon="info"
            items={[tr('about.limit1'), tr('about.limit2'), tr('about.limit3')]}
          />
        </Section>

        <div className="mt-auto">
          <BigButton
            variant="secondary"
            onClick={() => {
              window.location.hash = ''
              setStep('home')
            }}
          >
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
