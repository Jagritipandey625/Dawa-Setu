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
  'evidence.patientsGotToday': 'Patients who got it today: {n}',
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
  's2.title': 'Photo of the prescription',
  's2.fromGallery': 'Choose a photo from the gallery',
  's2.reading': 'Reading the prescription…',
  's2.privacy': 'The photo is sent once to read the medicine names. It is not saved.',
  's2.typeInstead': 'Type the names instead',
  's2.useSample': 'Use the sample prescription photo',
  's3.couldNotRead': "Couldn't read the photo — type the name",
  's3.someUnreadable': '{n} line(s) could not be read — type them',
  's3.fromPhoto': 'On the prescription: {text}',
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
  // S9 radar
  'radar.title': 'Department shortage radar',
  'radar.watermark': 'DEMO DATA — generated history + live demo taps',
  'radar.subtitle': '"Not given" reports, last 7 days',
  'radar.allLevels': 'All levels',
  'radar.notGiven': '{n} not given',
  'radar.lastSeen': 'last {ago}',
  'radar.trendUp': 'up {n} vs the 7 days before',
  'radar.trendDown': 'down {n} vs the 7 days before',
  'radar.trendFlat': 'same as the 7 days before',
  'radar.empty': 'No reports in this window',
  'radar.whyItMatters': 'Today the department sees indents, not what the counter could not give.',
  // S10 demo counter mode (#33) — a demo tool, labelled as such; not real authentication
  'counter.title': 'Demo counter mode',
  'counter.subtitle': 'For the pharmacist at the counter: one tap per medicine. Demo — not real stock.',
  'counter.pin': 'Demo PIN',
  'counter.pinHint': 'Ask the team for the demo PIN',
  'counter.pickOutlet': 'Pick your counter',
  'counter.govt': 'Government hospitals and centres',
  'counter.ja': 'Jan Aushadhi Kendras',
  'counter.search': 'Find a medicine',
  'counter.inStock': 'In stock',
  'counter.out': 'Out',
  'counter.saved': 'Saved: {status}',
  'counter.pending': '{n} taps will send when online',
  'counter.sent': 'Sent — other phones see it after "Refresh stock"',
  'counter.badPin': 'Wrong demo PIN — taps are kept on this phone',
  'counter.unavailable': 'Counter sync is not set up — taps are kept on this phone',
  'counter.noMedicines': 'No medicines found',
  'counter.changeOutlet': 'Change counter',
  'counter.showing': 'Showing {n} of {total}',
  // Live stock refresh (patient view)
  'stock.refresh': 'Refresh stock',
  'stock.refreshedNow': 'Stock refreshed just now',
  'stock.refreshFailed': "Couldn't refresh — showing saved stock",
  // S8 about
  'about.title': 'About AI, data & what is real',
  'about.aiDoes': 'What the AI does',
  'about.aiDoes1': 'Reads the prescription photo into text lines',
  'about.aiDoes2': 'Ranks name candidates for you to choose from',
  'about.aiDoes3': 'Explains a composition in plain Hindi',
  'about.aiNever': 'What the AI never does',
  'about.aiNever1': 'Pick your medicine — you tap it yourself',
  'about.aiNever2': 'Decide a substitution — the pharmacist decides',
  'about.aiNever3': 'Give dosage, diagnosis or treatment advice',
  'about.gates': 'Two human gates',
  'about.gate1': 'You tap the correct medicine from the shortlist. Nothing is chosen for you.',
  'about.gate2': 'Every alternative says "Same composition — show this to the pharmacist".',
  'about.howBadge': 'How the stock badge is decided',
  'about.howBadge1': '12 hours or less, from the store sheet or the counter, and the latest report says in stock → "Available".',
  'about.howBadge2': '12 to 72 hours, or reported by a patient → "Possibly available".',
  'about.howBadge3': 'Older than 72 hours, or no timestamp → "Stock not known".',
  'about.sources': 'Data sources',
  'about.dataAsOf': 'Data as of {date}',
  'about.kindReal': 'Real',
  'about.kindDemo': 'Demo',
  'about.kindDerived': 'Built from real data',
  'about.privacy': 'Privacy',
  'about.privacy1': 'No name, phone, ID or login. You stay anonymous.',
  'about.privacy2': 'The prescription photo is not stored.',
  'about.privacy3': 'A tap sends only: facility, composition, status, time.',
  'about.limits': 'Limits',
  'about.limit1': 'Medicine data is not pharmacist-verified.',
  'about.limit2': 'National lists (NLEM/NHSRC) — UP\u2019s own list may differ.',
  'about.limit3': 'Stock and reports are demo data, labelled everywhere.',
  's5.answerAll': 'Answer every medicine to continue',
  's5.markedGot': 'Marked "Got it": {name}',
  's5.markedNotGiven': 'Marked "Not given": {name}',
  's6.notGivenAtCounter': 'Not given at the free counter',
  's6.noJaMatch': 'No Jan Aushadhi medicine with the same composition',
  's6.gotJa': 'Got it at Jan Aushadhi',
  's6.gotPrivate': 'Bought at a private shop',
  'price.perUnit': '₹{price} per unit',
  's4.savingSource': 'Brand price from an online listing, date unknown',
  's1.checkStrip': 'Check a medicine strip',
  's11.title': 'Check a medicine strip',
  's11.intro': 'Compare the batch number with CDSCO quality alerts.',
  's11.monthsChecked': 'Lists checked: {months}',
  's11.takePhoto': 'Take a photo of the strip',
  's11.sampleA': 'Sample strip A',
  's11.sampleB': 'Sample strip B',
  's11.reading': 'Reading the strip…',
  's11.photoNote': 'The photo is sent once to read the strip. It is not saved.',
  's11.readFailed': 'Couldn’t read the photo — type the details',
  's11.batchUnreadable': 'Couldn’t read the batch number — type it',
  's11.product': 'Medicine name on the strip',
  's11.batch': 'Batch number',
  's11.batchExample': 'e.g. B2026-418',
  's11.maker': 'Made by',
  's11.check': 'Check',
  's11.needBatch': 'Type the batch number to check',
  's11.reason': 'Reason: {reason}',
  's11.lab': 'Tested by: {lab}',
  's11.checkAnother': 'Check another strip',
  's11.alertSource': 'CDSCO alert',
  'strip.cat.NSQ': 'Not of Standard Quality',
  'strip.cat.spurious': 'Spurious',
  'strip.cat.misbranded': 'Misbranded',
  's6.stop': 'Stop {n}',
  's6.askHere': 'Ask here for',
  's6.gotHere': 'Got it here',
  's6.leftoverStockNotKnown': 'Stock not known nearby — ask at one of these Kendras',
  's6.leftoverOverLimit': 'More stops needed — try these Kendras next',
  's6.nothingLeft': 'Nothing left to get',
  's6.gotSoFar': 'Got on this trip',
  'radar.liveUpdated': 'Live counts updated {ago}',
  'radar.offline': 'Offline — showing saved counts',
  'radar.refresh': 'Refresh',
  'evidence.patientsNotGivenToday': 'Patients not given it today: {n}',
  'how.strong': 'Strong evidence',
  'how.some': 'Some evidence',
  'how.weak': 'Weak evidence',
  'how.none': 'No recent reports',
  'how.rule': 'Newer reports count more. A store sheet or counter check counts more than one patient report. "Available" needs a check within 12 hours that says in stock.',
  'how.demo': 'These reports are demo data.',
  'common.close': 'Close',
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
  'demo.ribbon': 'डेमो डेटा — स्टॉक और रिपोर्ट असली नहीं, डेमो के लिए बनाए गए हैं',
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
  's2.title': 'पर्ची की फोटो',
  's2.fromGallery': 'गैलरी से फोटो चुनें',
  's2.reading': 'पर्ची पढ़ी जा रही है…',
  's2.privacy': 'फोटो सिर्फ़ दवा के नाम पढ़ने के लिए एक बार भेजी जाती है। इसे सेव नहीं किया जाता।',
  's2.typeInstead': 'इसके बजाय नाम लिखें',
  's2.useSample': 'नमूना पर्ची की फोटो इस्तेमाल करें',
  's3.couldNotRead': 'फोटो पढ़ी नहीं जा सकी — दवा का नाम लिखें',
  's3.someUnreadable': '{n} लाइन पढ़ी नहीं जा सकीं — उन्हें लिखें',
  's3.fromPhoto': 'पर्ची पर लिखा है: {text}',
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
  's4.saving': 'लगभग ₹{amount} बच सकते हैं',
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
  's7.sharedAnonymously': 'विभाग को बिना नाम के भेजा गया (डेमो)',
  // S9 radar
  'radar.title': 'विभाग शॉर्टेज रडार',
  'radar.watermark': 'डेमो डेटा — बनाया गया इतिहास + लाइव डेमो टैप',
  'radar.subtitle': 'पिछले 7 दिन की "नहीं मिली" रिपोर्ट',
  'radar.allLevels': 'सभी स्तर',
  'radar.notGiven': '{n} बार नहीं मिली',
  'radar.lastSeen': 'आखिरी {ago}',
  'radar.trendUp': 'पिछले 7 दिन से {n} ज़्यादा',
  'radar.trendDown': 'पिछले 7 दिन से {n} कम',
  'radar.trendFlat': 'पिछले 7 दिन जितना ही',
  'radar.empty': 'इस अवधि में कोई रिपोर्ट नहीं',
  'radar.whyItMatters': 'आज विभाग को इंडेंट दिखते हैं, यह नहीं कि काउंटर क्या नहीं दे पाया।',
  // S10 डेमो काउंटर मोड
  'counter.title': 'डेमो काउंटर मोड',
  'counter.subtitle': 'काउंटर पर फार्मासिस्ट के लिए: हर दवा के लिए एक टैप। डेमो — असली स्टॉक नहीं।',
  'counter.pin': 'डेमो PIN',
  'counter.pinHint': 'डेमो PIN टीम से पूछें',
  'counter.pickOutlet': 'अपना काउंटर चुनें',
  'counter.govt': 'सरकारी अस्पताल और केंद्र',
  'counter.ja': 'जन औषधि केंद्र',
  'counter.search': 'दवा खोजें',
  'counter.inStock': 'स्टॉक में है',
  'counter.out': 'खत्म है',
  'counter.saved': 'सेव हुआ: {status}',
  'counter.pending': '{n} टैप इंटरनेट आने पर भेजे जाएँगे',
  'counter.sent': 'भेज दिया — दूसरे फोन "स्टॉक ताज़ा करें" दबाने पर देखेंगे',
  'counter.badPin': 'डेमो PIN गलत है — टैप इसी फोन में रखे हैं',
  'counter.unavailable': 'काउंटर सिंक चालू नहीं है — टैप इसी फोन में रखे हैं',
  'counter.noMedicines': 'कोई दवा नहीं मिली',
  'counter.changeOutlet': 'काउंटर बदलें',
  'counter.showing': '{total} में से {n} दिख रही हैं',
  // स्टॉक ताज़ा करना
  'stock.refresh': 'स्टॉक ताज़ा करें',
  'stock.refreshedNow': 'स्टॉक अभी ताज़ा हुआ',
  'stock.refreshFailed': 'ताज़ा नहीं हो सका — सेव किया हुआ स्टॉक दिख रहा है',
  // S8 about
  'about.title': 'AI, डेटा और क्या असली है',
  'about.aiDoes': 'AI क्या करता है',
  'about.aiDoes1': 'पर्ची की फोटो को लाइनों में पढ़ता है',
  'about.aiDoes2': 'नाम के सुझाव क्रम में दिखाता है, चुनते आप हैं',
  'about.aiDoes3': 'कम्पोज़िशन को आसान हिंदी में समझाता है',
  'about.aiNever': 'AI कभी नहीं करता',
  'about.aiNever1': 'आपकी दवा खुद नहीं चुनता — आप टैप करते हैं',
  'about.aiNever2': 'दवा बदलने का फैसला नहीं करता — फार्मासिस्ट करते हैं',
  'about.aiNever3': 'खुराक, बीमारी या इलाज की सलाह नहीं देता',
  'about.gates': 'दो जगह इंसान तय करता है',
  'about.gate1': 'सूची में से सही दवा आप टैप करते हैं। कुछ पहले से चुना नहीं होता।',
  'about.gate2': 'हर विकल्प पर लिखा है: "वही कम्पोज़िशन — यह फार्मासिस्ट को दिखाएँ"।',
  'about.howBadge': 'स्टॉक बैज कैसे तय होता है',
  'about.howBadge1': '12 घंटे या उससे कम, दुकान की शीट या काउंटर से, और ताज़ा रिपोर्ट में दवा है → "मिल रही है"।',
  'about.howBadge2': '12 से 72 घंटे, या मरीज़ की रिपोर्ट → "शायद मिल रही है"।',
  'about.howBadge3': '72 घंटे से पुरानी, या समय नहीं → "स्टॉक पता नहीं"।',
  'about.sources': 'डेटा स्रोत',
  'about.dataAsOf': 'डेटा {date} तक का',
  'about.kindReal': 'असली',
  'about.kindDemo': 'डेमो',
  'about.kindDerived': 'असली डेटा से बना',
  'about.privacy': 'निजता',
  'about.privacy1': 'नाम, फ़ोन, पहचान या लॉगिन कुछ नहीं। आप गुमनाम रहते हैं।',
  'about.privacy2': 'पर्ची की फोटो सहेजी नहीं जाती।',
  'about.privacy3': 'टैप से सिर्फ़ यह जाता है: अस्पताल, कम्पोज़िशन, स्थिति, समय।',
  'about.limits': 'सीमाएँ',
  'about.limit1': 'दवा डेटा फार्मासिस्ट से जाँचा नहीं गया है।',
  'about.limit2': 'राष्ट्रीय सूचियाँ (NLEM/NHSRC) — यूपी की अपनी सूची अलग हो सकती है।',
  'about.limit3': 'स्टॉक और रिपोर्ट डेमो डेटा हैं, हर जगह लिखा है।',
  's5.answerAll': 'आगे बढ़ने के लिए हर दवा पर जवाब दें',
  's5.markedGot': '"मिल गई" दर्ज: {name}',
  's5.markedNotGiven': '"नहीं मिली" दर्ज: {name}',
  's6.notGivenAtCounter': 'मुफ़्त काउंटर पर नहीं मिली',
  's6.noJaMatch': 'जन औषधि में वही कम्पोज़िशन वाली दवा नहीं',
  's6.gotJa': 'जन औषधि से मिल गई',
  's6.gotPrivate': 'प्राइवेट दुकान से ली',
  'price.perUnit': '₹{price} प्रति यूनिट',
  's4.savingSource': 'ब्रांड की क़ीमत ऑनलाइन सूची से, तारीख़ पता नहीं',
  's1.checkStrip': 'दवा की पट्टी जाँचें',
  's11.title': 'दवा की पट्टी जाँचें',
  's11.intro': 'बैच नंबर को CDSCO की गुणवत्ता चेतावनी सूचियों से मिलाएँ।',
  's11.monthsChecked': 'जाँची गई सूचियाँ: {months}',
  's11.takePhoto': 'पट्टी की फोटो खींचें',
  's11.sampleA': 'नमूना पट्टी A',
  's11.sampleB': 'नमूना पट्टी B',
  's11.reading': 'पट्टी पढ़ी जा रही है…',
  's11.photoNote': 'पट्टी पढ़ने के लिए फोटो एक बार भेजी जाती है। सहेजी नहीं जाती।',
  's11.readFailed': 'फोटो नहीं पढ़ी जा सकी — जानकारी लिखें',
  's11.batchUnreadable': 'बैच नंबर नहीं पढ़ा जा सका — लिखें',
  's11.product': 'पट्टी पर दवा का नाम',
  's11.batch': 'बैच नंबर',
  's11.batchExample': 'जैसे: B2026-418',
  's11.maker': 'बनाने वाली कंपनी',
  's11.check': 'जाँचें',
  's11.needBatch': 'जाँचने के लिए बैच नंबर लिखें',
  's11.reason': 'कारण: {reason}',
  's11.lab': 'जाँच: {lab}',
  's11.checkAnother': 'दूसरी पट्टी जाँचें',
  's11.alertSource': 'CDSCO चेतावनी',
  'strip.cat.NSQ': 'मानक गुणवत्ता से कम (NSQ)',
  'strip.cat.spurious': 'स्प्यूरियस (CDSCO श्रेणी)',
  'strip.cat.misbranded': 'गलत लेबल (misbranded)',
  's6.stop': 'पड़ाव {n}',
  's6.askHere': 'यहाँ माँगें',
  's6.gotHere': 'यहाँ मिल गई',
  's6.leftoverStockNotKnown': 'आस-पास स्टॉक पता नहीं — इनमें से किसी केंद्र पर पूछें',
  's6.leftoverOverLimit': 'और पड़ाव चाहिए — अगली बार इन केंद्रों पर देखें',
  's6.nothingLeft': 'कुछ बाकी नहीं',
  's6.gotSoFar': 'इस चक्कर में मिली',
  'radar.liveUpdated': 'लाइव गिनती {ago} अपडेट हुई',
  'radar.offline': 'ऑफ़लाइन — सहेजी गई गिनती',
  'radar.refresh': 'ताज़ा करें',
  'evidence.patientsNotGivenToday': 'आज {n} मरीज़ों को नहीं मिली',
  'how.strong': 'पक्की जानकारी',
  'how.some': 'कुछ जानकारी',
  'how.weak': 'कम जानकारी',
  'how.none': 'हाल की कोई रिपोर्ट नहीं',
  'how.rule': 'नई रिपोर्ट ज़्यादा मायने रखती है। दुकान की शीट या काउंटर की जाँच एक मरीज़ की रिपोर्ट से ज़्यादा भरोसेमंद है। "मिल रही है" तभी, जब 12 घंटे के अंदर की जाँच में दवा हो।',
  'how.demo': 'ये रिपोर्ट डेमो डेटा हैं।',
  'common.close': 'बंद करें',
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
