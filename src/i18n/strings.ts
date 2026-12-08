// UI text lives here and nowhere else (issue #4). Owner: Jagriti.
// Copy rules: docs/PLAN.md §4.4 and CLAUDE.md §2. Hindi is the default language.
// Every phrase a screen shows must be a key here, so the banned-word test (T21) can see it.

export const LANGS = ['hi', 'en'] as const
export type Lang = (typeof LANGS)[number]

export const DEFAULT_LANG: Lang = 'hi'
const LANG_STORAGE_KEY = 'ds.lang'

/**
 * English is the key source of truth; `hi` must provide the same keys (enforced by the type below).
 * `{placeholders}` are filled by `t()`.
 */
const en = {
  // App
  'app.name': 'Dawa Setu',
  'app.tagline': 'Free government medicine first, one trip, honest stock timestamps.',
  'lang.hi': 'हिंदी',
  'lang.en': 'English',

  // Tier headers — the order is fixed (CLAUDE.md §3), never sorted
  'tier.govtFree': '① Government free',
  'tier.govtLowCost': '② Government low-cost (HRF / Jan Aushadhi)',
  'tier.private': '③ Private',

  // Government free list
  'govt.listedFree': 'Listed as free ({level} level)',
  'govt.notListed': 'Not on the free list',
  'govt.listedMoleculeForm': 'This medicine (in this form) is listed as free — ask about the strength at the counter',
  'govt.askAtCounter': 'Ask for these medicines at the counter',
  'govt.nationalListNote': 'National list (NLEM/NHSRC) — UP’s own list may differ',

  // Alternatives — the app never decides a swap
  'alt.sameComposition': 'Same composition — show this to the pharmacist',
  'alt.compositionUnknown': 'Composition not known — show this to the pharmacist',

  // Stock badge words — decided by the confidence engine, never by the UI
  'stock.availableSheet': 'Available · {ago}, from the store’s stock sheet',
  'stock.availableCounter': 'Available · {ago}, from the counter',
  'stock.possiblyAvailable': 'Possibly available · {ago}',
  'stock.reportedOut': 'Reported out · {ago}',
  'stock.mixed': 'Mixed reports — ask first',
  'stock.unknown': 'Stock not known',

  // Evidence lines shown under the badge
  'evidence.sheetUpdated': 'Store sheet updated {time}',
  'evidence.patientsGotToday': '{n} patients got it today',
  'evidence.fromCounter': 'From the counter, {ago}',
  'evidence.howWeKnow': 'How do we know?',

  // Demo-data labels (CLAUDE.md §2 — demo rows are always tagged)
  'demo.tag': 'Demo',
  'demo.price': 'Demo price',
  'demo.ribbon': 'Demo data — stock and reports are simulated',
  'demo.noLiveFeed': 'No live outlet feed yet — showing demo data',
  'demo.radarWatermark': 'DEMO DATA',

  // Prices
  'price.notAvailable': 'Price not available',
  'price.legalMax': 'Legal maximum price (NPPA, {date})',

  // Safety
  'safety.hardStop': 'Do not change this medicine without your doctor’s advice',

  // Strip check — never “safe”, “genuine” or the f-word for a counterfeit
  'strip.flagged': 'This batch is on CDSCO’s {category} list ({month}). Pause and ask the pharmacist.',
  'strip.noMatch': 'Not on the lists we checked ({months}). This is not a guarantee.',
  'strip.needMore': 'Add the product name or the maker to check this batch',

  // Patient actions
  'action.gotIt': 'Got it',
  'action.notGiven': 'Not given',
  'action.undo': 'Undo',
  'action.newPrescription': 'New prescription',

  // Relative time — every stock claim is shown with its age (CLAUDE.md §2)
  'time.justNow': 'just now',
  'time.minutesAgo': '{n} min ago',
  'time.hoursAgo': '{n} h ago',
  'time.daysAgo': '{n} d ago',

  // Footer
  'footer.about': 'About AI & data',

  // Screens
  'common.loading': 'Loading…',
  'common.back': 'Back',
  'common.continue': 'Continue',
  'common.change': 'Change',
  'common.dataError': 'Could not load the medicine data. Try again.',
  'level.SC': 'Sub-centre',
  'level.PHC': 'PHC',
  'level.CHC': 'CHC',
  'level.DH': 'District Hospital',
  'level.MC': 'Medical College',
  's1.whichHospital': 'Which hospital are you at?',
  's1.searchHospital': 'Search for a hospital',
  's1.takePhoto': 'Take a photo of the prescription',
  's1.typeName': 'Type the medicine name',
  's1.onCampusKendra': 'Jan Aushadhi Kendra on campus',
  's3.title': 'Which medicine is written here?',
  's3.tapTheOne': 'Tap the one on your prescription',
  's3.noneOfThese': 'None of these',
  's3.addMedicine': 'Add a medicine',
  's3.remove': 'Remove',
  's3.typeToSearch': 'Type a medicine name',
  's3.noMatch': 'No medicine found by that name',
  's3.seePlan': 'See my plan',
  's4.title': 'Your medicine plan',
  's4.askAtCounter': 'Ask for this at the free counter',
  's4.saving': 'You save about ₹{amount}',
  's4.goToSlip': 'Show at the counter',
  's5.title': 'Ask for these at the counter',
  's5.showThisScreen': 'Show this screen at the counter',
  's5.allAnswered': 'Next step',
  's6.title': 'Still to get',
  's6.nearestKendras': 'Nearest Jan Aushadhi Kendras',
  's6.onCampusFirst': 'On this hospital campus',
  's6.distanceAbout': 'about {value} {unit}',
  's6.distanceExact': '{value} {unit}',
  's6.openInMaps': 'Open in Maps',
  's6.done': 'Done',
  's7.title': 'Your trip',
  's7.gotFree': 'Got free at the counter: {n}',
  's7.gotJa': 'Bought at Jan Aushadhi: {n}',
  's7.gotPrivate': 'Bought at a private shop: {n}',
  's7.stillMissing': 'Still missing: {n}',
  's7.sharedAnonymously': 'Shared anonymously with the department (demo)',
  // Grievance (information only, verified channel)
  'complaint.card': 'Free-list medicine not given? National health helpline 104',
} as const

export type StringKey = keyof typeof en

const hi: Record<StringKey, string> = {
  // App
  'app.name': 'दवा सेतु',
  'app.tagline': 'पहले सरकारी मुफ़्त दवा, एक ही चक्कर, और सही समय की जानकारी।',
  'lang.hi': 'हिंदी',
  'lang.en': 'English',

  // Tier headers
  'tier.govtFree': '① सरकारी मुफ़्त',
  'tier.govtLowCost': '② सरकारी कम क़ीमत (HRF / जन औषधि)',
  'tier.private': '③ प्राइवेट',

  // Government free list
  'govt.listedFree': 'मुफ़्त सूची में है ({level} स्तर)',
  'govt.notListed': 'मुफ़्त सूची में नहीं है',
  'govt.listedMoleculeForm': 'यह दवा (इसी रूप में) मुफ़्त सूची में है — मात्रा काउंटर पर पूछें',
  'govt.askAtCounter': 'काउंटर पर ये दवाएँ माँगें',
  'govt.nationalListNote': 'राष्ट्रीय सूची (NLEM/NHSRC) — यूपी की अपनी सूची अलग हो सकती है',

  // Alternatives
  'alt.sameComposition': 'वही कम्पोज़िशन — यह फार्मासिस्ट को दिखाएँ',
  'alt.compositionUnknown': 'कम्पोज़िशन पता नहीं — यह फार्मासिस्ट को दिखाएँ',

  // Stock badge words
  'stock.availableSheet': 'मिल रही है · {ago}, दुकान की स्टॉक शीट से',
  'stock.availableCounter': 'मिल रही है · {ago}, काउंटर से',
  'stock.possiblyAvailable': 'शायद मिल रही है · {ago}',
  'stock.reportedOut': 'खत्म बताई गई · {ago}',
  'stock.mixed': 'अलग-अलग जानकारी — पहले पूछ लें',
  'stock.unknown': 'स्टॉक पता नहीं',

  // Evidence lines
  'evidence.sheetUpdated': 'दुकान की शीट {time} पर अपडेट हुई',
  'evidence.patientsGotToday': 'आज {n} मरीज़ों को मिली',
  'evidence.fromCounter': 'काउंटर से, {ago}',
  'evidence.howWeKnow': 'यह कैसे पता चला?',

  // Demo-data labels
  'demo.tag': 'डेमो',
  'demo.price': 'डेमो क़ीमत',
  'demo.ribbon': 'डेमो डेटा — स्टॉक और रिपोर्ट बनाए गए हैं',
  'demo.noLiveFeed': 'अभी किसी दुकान की लाइव फ़ीड नहीं — डेमो डेटा दिखाया जा रहा है',
  'demo.radarWatermark': 'डेमो डेटा',

  // Prices
  'price.notAvailable': 'क़ीमत उपलब्ध नहीं',
  'price.legalMax': 'क़ानूनी अधिकतम क़ीमत (NPPA, {date})',

  // Safety
  'safety.hardStop': 'यह दवा डॉक्टर की सलाह के बिना न बदलें',

  // Strip check
  'strip.flagged': 'यह बैच CDSCO की {category} सूची में है ({month})। रुकें और फार्मासिस्ट से पूछें।',
  'strip.noMatch': 'हमने जो सूचियाँ देखीं ({months}), उनमें यह नहीं मिला। यह कोई गारंटी नहीं है।',
  'strip.needMore': 'इस बैच को जाँचने के लिए दवा का नाम या बनाने वाली कंपनी भी लिखें',

  // Patient actions
  'action.gotIt': 'मिल गई',
  'action.notGiven': 'नहीं मिली',
  'action.undo': 'वापस',
  'action.newPrescription': 'नई पर्ची',

  // Relative time
  'time.justNow': 'अभी',
  'time.minutesAgo': '{n} मिनट पहले',
  'time.hoursAgo': '{n} घंटे पहले',
  'time.daysAgo': '{n} दिन पहले',

  // Footer
  'footer.about': 'AI और डेटा के बारे में',

  // Screens
  'common.loading': 'लोड हो रहा है…',
  'common.back': 'पीछे',
  'common.continue': 'आगे बढ़ें',
  'common.change': 'बदलें',
  'common.dataError': 'दवा डेटा लोड नहीं हो सका। फिर कोशिश करें।',
  'level.SC': 'उप-केंद्र',
  'level.PHC': 'PHC',
  'level.CHC': 'CHC',
  'level.DH': 'जिला अस्पताल',
  'level.MC': 'मेडिकल कॉलेज',
  's1.whichHospital': 'आप किस अस्पताल में हैं?',
  's1.searchHospital': 'अस्पताल खोजें',
  's1.takePhoto': 'पर्ची की फोटो खींचें',
  's1.typeName': 'दवा का नाम लिखें',
  's1.onCampusKendra': 'इसी कैंपस में जन औषधि केंद्र',
  's3.title': 'यहाँ कौन-सी दवा लिखी है?',
  's3.tapTheOne': 'अपनी पर्ची वाली दवा पर टैप करें',
  's3.noneOfThese': 'इनमें से कोई नहीं',
  's3.addMedicine': 'दवा जोड़ें',
  's3.remove': 'हटाएँ',
  's3.typeToSearch': 'दवा का नाम लिखें',
  's3.noMatch': 'इस नाम से कोई दवा नहीं मिली',
  's3.seePlan': 'मेरा प्लान देखें',
  's4.title': 'आपका दवा प्लान',
  's4.askAtCounter': 'मुफ़्त काउंटर पर यह माँगें',
  's4.saving': 'लगभग ₹{amount} बचेंगे',
  's4.goToSlip': 'काउंटर पर दिखाएँ',
  's5.title': 'काउंटर पर ये दवाएँ माँगें',
  's5.showThisScreen': 'यह स्क्रीन काउंटर पर दिखाएँ',
  's5.allAnswered': 'अगला कदम',
  's6.title': 'ये अभी बाकी हैं',
  's6.nearestKendras': 'नज़दीकी जन औषधि केंद्र',
  's6.onCampusFirst': 'इसी अस्पताल कैंपस में',
  's6.distanceAbout': 'लगभग {value} {unit}',
  's6.distanceExact': '{value} {unit}',
  's6.openInMaps': 'Maps में खोलें',
  's6.done': 'पूरा हुआ',
  's7.title': 'आपका चक्कर',
  's7.gotFree': 'काउंटर से मुफ़्त मिली: {n}',
  's7.gotJa': 'जन औषधि से ली: {n}',
  's7.gotPrivate': 'प्राइवेट दुकान से ली: {n}',
  's7.stillMissing': 'अभी बाकी: {n}',
  's7.sharedAnonymously': 'विभाग को गुप्त रूप से भेजा गया (डेमो)',
  // Grievance
  'complaint.card': 'मुफ़्त सूची की दवा नहीं मिली? राष्ट्रीय स्वास्थ्य हेल्पलाइन 104',
}

export const strings: Record<Lang, Record<StringKey, string>> = { hi, en }

/** The language the patient chose, from localStorage. Hindi unless they switched. */
export function getLang(): Lang {
  if (typeof localStorage === 'undefined') return DEFAULT_LANG
  const stored = localStorage.getItem(LANG_STORAGE_KEY)
  return LANGS.includes(stored as Lang) ? (stored as Lang) : DEFAULT_LANG
}

/** Remember the patient's language choice. */
export function setLang(lang: Lang): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(LANG_STORAGE_KEY, lang)
}

/**
 * Look up a phrase and fill its `{placeholders}`.
 * `lang` defaults to the stored language. A placeholder with no value is left as written,
 * so a missing param shows up in testing instead of rendering an empty claim.
 */
export function t(
  key: StringKey,
  params?: Record<string, string | number>,
  lang: Lang = getLang(),
): string {
  const template = strings[lang][key] ?? en[key]
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  )
}
