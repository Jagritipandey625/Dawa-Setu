// Core <-> UI type contract (docs/PLAN.md §7.2, v2). Issue #2.
// Change this file ONLY in its own small PR, reviewed by the other person (CLAUDE.md §5).
// Shapes are copied exactly from PLAN §7.2; only JSDoc is added here.

/**
 * Exact composition key: `salt_id:strength:unit(+...)|dosage_form|release_type`,
 * components sorted by salt_id, plain release = `IR`. Built only by `buildKey` (compositionKey.ts).
 * Two products are alternatives only if their keys are byte-identical.
 */
export type CompositionKey = string & { __brand: 'CompositionKey' };

/** Government facility level. Each level has its own free list (SC < PHC < CHC < DH < MC). */
export type FacilityLevel = 'SC' | 'PHC' | 'CHC' | 'DH' | 'MC';

/**
 * Stock freshness, computed at render time from `lastUpdatedAt` (never stored).
 * VERIFIED: <=12 h from counter_tap / outlet_sheet. ESTIMATED: 12-72 h, or patient-reported <=72 h. UNKNOWN: otherwise.
 */
export type Confidence = 'VERIFIED' | 'ESTIMATED' | 'UNKNOWN';

/** One step of the cascade. Order is fixed by `CASCADE`, never sorted. */
export type Tier = 'govt_free' | 'jan_aushadhi' | 'private';

/**
 * The fixed cascade order: government free -> government low-cost (HRF / Jan Aushadhi) -> private (last resort).
 * A constant, never a sort: government stays first even if a private shop is nearer or cheaper.
 */
export const CASCADE = ['govt_free', 'jan_aushadhi', 'private'] as const satisfies readonly Tier[];

/**
 * Who reported a stock status.
 * - `counter_tap`: pharmacist tapped it in counter mode (S10).
 * - `outlet_sheet`: read from the outlet's own inventory sheet (/api/stock).
 * - `patient_report`: a patient's Got it / Not given. Can never be VERIFIED.
 */
export type VerificationSource = 'counter_tap' | 'outlet_sheet' | 'patient_report';

/**
 * Where a stock row's data comes from. Everything except `live_sheet` is demo data and shows a "Demo" tag.
 * - `simulated`: generated demo stock (PLAN §5.4 D1-D3).
 * - `counter_mode`: a counter-mode tap (demo).
 * - `sample_sheet`: one of our sample outlet sheets (D4).
 * - `live_sheet`: a real outlet's shared sheet (no Demo tag).
 */
export type StockDataSource = 'simulated' | 'counter_mode' | 'sample_sheet' | 'live_sheet';

/** Direction of recent stock evidence, from the confidence engine (stockScore.ts). */
export type Outlook = 'recently_in' | 'recently_out' | 'mixed' | 'unknown';

/** One active ingredient of a product. */
export interface Comp {
  /** Salt id (the salt, not the molecule: metoprolol succinate != tartrate). */
  saltId: string;
  /** Display name of the salt, e.g. "Paracetamol". */
  saltName: string;
  /** Strength number, e.g. 500. null = unknown -> the product has no key. */
  strengthValue: number | null;
  /** Strength unit, e.g. "mg", "mcg", "mg/5ml". null = unknown -> no key. */
  strengthUnit: string | null;
}

/** A medicine that can be matched from a prescription line. All rows are demo_unverified. */
export interface Product {
  /** Stable product id from the data bundle (also the `medicine_id` in outlet sheets). */
  id: string;
  /** Display name as sold (brand name or Jan Aushadhi generic name). */
  name: string;
  /** Other spellings / names used by the fuzzy name matcher. */
  aliases: string[];
  /** 'ja' = Jan Aushadhi (PMBI) product, 'brand' = branded product. */
  kind: 'ja' | 'brand';
  /** Exact composition key, or null if any part is unknown (then never shown as an alternative). */
  key: CompositionKey | null;
  /** Active ingredients. */
  components: Comp[];
  /** Dosage form, e.g. "tablet", "capsule", "syrup". null = unknown -> no key. */
  dosageForm: string | null;
  /** Release type, e.g. "IR", "SR", "ER". Plain = "IR", never blank. null = unknown -> no key. */
  releaseType: string | null;
  /** Maximum retail price of the pack in rupees. null = "Price not available" (never 0). */
  mrp: number | null;
  /** Price per unit (tablet / capsule / ml) in rupees. null = not available. */
  ppu: number | null;
  /** Price source id (e.g. "pmbi_mrp"); 'demo' = demo price, shown with a "Demo price" chip. */
  priceSource: string | null;
  /** Date of the price source (ISO date). Shown in the SourceChip. */
  priceDate: string | null;
  /** Do-not-substitute (safety.json): hard stop, no alternatives in any tier. */
  dns: boolean;
  /** Always 'demo_unverified' in the prototype. Never set to verified. */
  dataStatus: 'demo_unverified';
}

/** Provenance for any number or claim shown in the UI (rendered by SourceChip). */
export interface SourceRef {
  /** Stable source id, e.g. "nlem_2022". */
  id: string;
  /** Human-readable label shown on the chip. */
  label: string;
  /** Date of the source (ISO date), or null if unknown. */
  date: string | null;
  /** Link to the public source, if there is one. */
  url?: string;
  /** True for demo data -> the chip shows a "Demo" tag. */
  demo?: boolean;
}

/** A place a patient can get medicine: government facility, Jan Aushadhi Kendra or private pharmacy. */
export interface Outlet {
  /** Stable outlet id. */
  id: string;
  /** Name in English / as listed in the source. */
  name: string;
  /** Hindi name, if available. */
  nameHi?: string;
  /** 'govt' = government facility, 'ja' = Jan Aushadhi Kendra, 'private' = private pharmacy. */
  kind: 'govt' | 'ja' | 'private';
  /** Facility level (government facilities only); decides which free list applies. */
  level?: FacilityLevel;
  /** Latitude (WGS84). */
  lat: number;
  /** Longitude (WGS84). */
  lng: number;
  /** How precise lat/lng is, in km (pincode-level geocodes are > 1 -> UI says "about X km"). */
  locationAccuracyKm: number;
  /** Street address, if known. */
  address?: string;
  /** Where this outlet record came from. */
  source: SourceRef;
  /**
   * Low-cost counters on the same campus (HRF / Jan Aushadhi). Government facilities only, from a
   * verified or derived source only; null/undefined = not known (never assume one exists).
   */
  lowCostOnCampus?: { kind: 'hrf' | 'ja'; note: string; source: SourceRef; /** Outlet id when it is a Kendra listed in outlets.json. */ outletId?: string }[] | null;
}

/** Stock of one composition at one outlet. */
export interface StockRow {
  /** Outlet this row is about. */
  outletId: string;
  /** Composition key the stock refers to. */
  key: CompositionKey;
  /** Last reported status. Shown only with its timestamp and source. */
  status: 'in_stock' | 'out_of_stock';
  /** ISO timestamp of the last update; null -> UNKNOWN. Freshness is computed from this at render time. */
  lastUpdatedAt: string | null;
  /** Who reported it. */
  verificationSource: VerificationSource;
  /** Where the data comes from; anything but 'live_sheet' is demo data. */
  dataSource: StockDataSource;
}

/** An anonymous patient tap. Exactly these five fields, nothing else (test T30). */
export interface PatientSignal {
  /** Government facility the patient chose on S1 (no finer location). */
  facilityId: string;
  /** Composition the tap is about. */
  key: CompositionKey;
  /** 'got' = Got it, 'not_given' = Not given. */
  status: 'got' | 'not_given';
  /** ISO timestamp of the tap. */
  ts: string;
  /** Always 'patient_tap'. */
  source: 'patient_tap';
}

/** Output of the confidence engine for one (outlet, key). The UI renders it; it never decides the words. */
export interface StockOutlook {
  /** Direction of the weighted evidence. */
  outlook: Outlook;
  /** Freshness of the newest piece of evidence. */
  confidence: Confidence;
  /** Evidence strength 1-5 (null when there is none). Shown only in "How do we know?", never as a probability. */
  strength: 1 | 2 | 3 | 4 | 5 | null;
  /** The most recent piece of evidence, for "last confirmed X ago, by ...". null when there is none. */
  newest: { source: VerificationSource; ts: string; dataSource: StockDataSource } | null;
  /** Up to 3 evidence lines as i18n keys + params, e.g. "Store sheet updated 09:05". */
  lines: string[];
}

/** An outlet with its distance and stock outlook for one composition, ready to render. */
export interface RankedOutlet {
  /** The outlet. */
  outlet: Outlet;
  /** Distance from the patient / chosen facility in km; null if location unknown. */
  distanceKm: number | null;
  /** The primary stock row shown in the evidence line (after merge); null = no row. */
  stock: StockRow | null;
  /** Confidence-engine result for this outlet and composition. */
  outlook: StockOutlook;
}

/** One line read from a prescription (OCR or typed). */
export interface RxLine {
  /** Line id within the session. */
  id: string;
  /** Text exactly as read / typed. */
  rawText: string;
  /** Top-3 name-matcher candidates (may be empty -> type-ahead). Never auto-selected. */
  candidates: Product[];
  /** The product the patient tapped (human gate 1); null until they choose. */
  chosen: Product | null;
}

/** What to ask for at the free counter (the counter slip). The UI formats it through i18n. */
export interface AskFor {
  /** Generic name built from the components, e.g. "Metformin". For DNS: the exact prescribed medicine. */
  genericName: string;
  /** Strength text, e.g. "500 mg"; null if unknown. */
  strength: string | null;
  /** Dosage form, e.g. "tablet"; null if unknown. */
  form: string | null;
  /** Release type, e.g. "SR"; null if unknown. */
  release: string | null;
  /** Same-key Jan Aushadhi product name, if one exists. Always null for DNS medicines. */
  jaProductName: string | null;
}

/** The cascade plan for one prescription line (built by cascade.ts). */
export interface PlanLine {
  /** The RxLine this plan is for. */
  rxLineId: string;
  /** The prescribed product the patient confirmed. */
  product: Product;
  /** True for do-not-substitute medicines: `ja` and `private` are null and the red banner shows. */
  hardStop: boolean;
  /** Tier 1: government free list for the chosen facility level. */
  govt: {
    /** Composition is on the free list for this level ("listed as free", never "you will get it"). */
    listed: boolean;
    /** 'exact' = same key; 'molecule_form' = same molecule + form, strength not confirmed; null = not listed. */
    match: 'exact' | 'molecule_form' | null;
    /** Free lists that list it (NLEM / NHSRC EDL / AAM EML). */
    sources: SourceRef[];
    /** What to ask for at the free counter. */
    askFor: AskFor;
    /** The chosen facility's dispensing counter with its stock outlook; null if no facility chosen. */
    counter: RankedOutlet | null;
  };
  /** Tier 2: same-composition Jan Aushadhi product. null if hard stop or no JA product with this key. */
  ja: {
    /** JA product with the byte-identical key. */
    product: Product;
    /** JA price per unit; null = "Price not available". */
    ppu: number | null;
    /** Saving vs the prescribed product, only if both prices exist; else null (omitted in UI). */
    saving: number | null;
    /** On-campus HRF/JA first, then Kendras ranked by outlook -> confidence -> distance. */
    outlets: RankedOutlet[];
  } | null;
  /** Tier 3 (last resort): private pharmacies. null if hard stop. */
  private: {
    /** NPPA "Legal maximum price" per unit (never "market price"); null if not on the ceiling list. */
    ceilingPpu: number | null;
    /** Source and date of the ceiling price. */
    ceilingSource: SourceRef | null;
    /** Private pharmacies ranked by outlook -> confidence -> distance. */
    outlets: RankedOutlet[];
  } | null;
  /** Patient's outcome for this line, from the Got it / Not given taps. */
  status: 'pending' | 'got_govt' | 'got_ja' | 'got_private' | 'not_got';
}

/** One batch from a CDSCO "Not of Standard Quality" / spurious / misbranded alert (or a demo entry). */
export interface NsqRecord {
  /** Product name as printed in the alert. */
  product: string;
  /** Batch number as printed in the alert. */
  batchNo: string;
  /** Manufacturer as printed. Demo entries use fictional manufacturers only. */
  manufacturer: string;
  /** Date of manufacture as printed (ISO or "MM/YYYY"), if given. */
  mfgDate: string | null;
  /** Date of expiry as printed, if given. */
  expDate: string | null;
  /** Reason / test failed (e.g. "Assay", "Dissolution"), if given. */
  reason: string | null;
  /** Reporting lab / drawn by, if given. */
  lab: string | null;
  /** CDSCO category. */
  category: 'NSQ' | 'spurious' | 'misbranded';
  /** Alert month, e.g. "2026-10". */
  alertMonth: string;
  /** Link to the CDSCO PDF this row came from. */
  sourceUrl: string;
  /** True for our demo entries (fictional maker) -> shown with a "Demo" tag. */
  demo: boolean;
}

/** Result of a strip check. Never "safe", "genuine" or "fake". */
export interface StripCheckResult {
  /** 'flagged' = on a list; 'no_match' = not on the lists checked; 'need_more' = add product or maker. */
  result: 'flagged' | 'no_match' | 'need_more';
  /** Matching alert rows (empty unless flagged). */
  matches: NsqRecord[];
  /** Alert months that were checked, e.g. ["2026-09", "2026-10"]. */
  monthsChecked: string[];
}
