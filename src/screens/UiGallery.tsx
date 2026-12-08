import { useState, type ReactNode } from 'react'
import type { Comp, SourceRef, Tier } from '../core/types'
import { LANGS, type Lang } from '../i18n/strings'
import {
  AppShell,
  BigButton,
  Card,
  CompositionLine,
  DemoRibbon,
  DemoTag,
  Footer,
  HardStopBanner,
  Icon,
  ICON_NAMES,
  LangProvider,
  SourceChip,
  StockBadge,
  TierHeader,
  UndoToast,
} from '../ui'

/**
 * Living style guide at /#ui (issue #3). Headings are component names, not patient copy,
 * so every patient-facing string you see below comes from src/i18n.
 * Check it at 320, 360 and 1366 px.
 */

// A fixed clock so the freshness badges look the same every time this page is opened.
const NOW = new Date('2026-12-09T10:00:00+05:30')
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()

const METFORMIN: Comp[] = [
  { saltId: 'metformin_hcl', saltName: 'Metformin', strengthValue: 500, strengthUnit: 'mg' },
]
const FDC: Comp[] = [
  { saltId: 'amlodipine_besilate', saltName: 'Amlodipine', strengthValue: 5, strengthUnit: 'mg' },
  { saltId: 'telmisartan', saltName: 'Telmisartan', strengthValue: 40, strengthUnit: 'mg' },
]

const NLEM_SOURCE: SourceRef = { id: 'nlem_2022', label: 'NLEM 2022', date: '2022-09-13' }
const SHEET_SOURCE: SourceRef = {
  id: 'outlet_sheet',
  label: 'Outlet stock sheet',
  date: '2026-12-09',
  demo: true,
}

const TIERS: Tier[] = ['govt_free', 'jan_aushadhi', 'private']

function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-grey-tint pt-4">
      <h2 className="font-mono text-sm text-grey">{name}</h2>
      {children}
    </section>
  )
}

export default function UiGallery() {
  const [lang, setLang] = useState<Lang>('hi')

  return (
    <AppShell>
      <DemoRibbon />

      <div className="flex flex-col gap-5 p-4">
        <div className="flex gap-2">
          {LANGS.map((l) => (
            <BigButton
              key={l}
              full={false}
              variant={l === lang ? 'primary' : 'secondary'}
              onClick={() => setLang(l)}
            >
              {l}
            </BigButton>
          ))}
        </div>

        <LangProvider lang={lang}>
          <Section name="Icon">
            <p className="flex flex-wrap gap-3 text-2xl text-navy">
              {ICON_NAMES.map((n) => (
                <Icon key={n} name={n} />
              ))}
            </p>
          </Section>

          <Section name="BigButton">
            <BigButton icon="camera">photo</BigButton>
            <BigButton variant="secondary" icon="pill">
              type
            </BigButton>
            <BigButton variant="danger" icon="cross">
              out
            </BigButton>
          </Section>

          <Section name="TierHeader">
            {TIERS.map((tier) => (
              <TierHeader key={tier} tier={tier} />
            ))}
          </Section>

          <Section name="StockBadge">
            <StockBadge confidence="VERIFIED" source="outlet_sheet" lastUpdatedAt={hoursAgo(3)} now={NOW} demo />
            <StockBadge confidence="VERIFIED" source="counter_tap" lastUpdatedAt={hoursAgo(2)} now={NOW} />
            <StockBadge confidence="ESTIMATED" lastUpdatedAt={hoursAgo(30)} now={NOW} />
            <StockBadge confidence="UNKNOWN" lastUpdatedAt={null} now={NOW} />
          </Section>

          <Section name="CompositionLine">
            <Card>
              <CompositionLine components={METFORMIN} dosageForm="tablet" releaseType="SR" />
              <CompositionLine components={FDC} dosageForm="tablet" releaseType="IR" />
              <CompositionLine components={METFORMIN} dosageForm="tablet" releaseType="IR" slip />
            </Card>
          </Section>

          <Section name="SourceChip / DemoTag">
            <p className="flex flex-wrap items-center gap-2">
              <SourceChip source={NLEM_SOURCE} />
              <SourceChip source={SHEET_SOURCE} />
              <DemoTag />
            </p>
          </Section>

          <Section name="HardStopBanner">
            <HardStopBanner />
          </Section>

          <Section name="UndoToast">
            <UndoToast message="Metformin 500 mg · tablet · SR" onUndo={() => undefined} />
          </Section>

          <Section name="Card">
            <Card>
              <CompositionLine components={METFORMIN} dosageForm="tablet" releaseType="SR" />
              <div className="mt-2 flex flex-wrap gap-2">
                <StockBadge confidence="ESTIMATED" lastUpdatedAt={hoursAgo(20)} now={NOW} demo />
                <SourceChip source={SHEET_SOURCE} />
              </div>
            </Card>
          </Section>

          <Footer />
        </LangProvider>
      </div>
    </AppShell>
  )
}
