"""Shared name splitter: raw product text -> components(name,strength), dosage_form, release_type, pack.
Heuristic. Never guesses: rows it cannot fully resolve get parse_status != 'ok'."""
import re

FORMS = [  # (regex, schema dosage_form)
    (r'orally disintegrating strips?|oral(?:ly)? (?:film|strips?)', 'other'),
    (r'powder for inhalation|inhalation powder|dry powder inhaler|rotacaps?|rotahaler', 'inhaler'),
    (r'inhaler|inhalation|mdi|respules?|nebuli[sz]', 'inhaler'),
    (r'dry syrup|oral suspension|suspension', 'suspension'),
    (r'syrup|oral liquid|elixir|linctus|solution|oral drops?|liquid', 'syrup'),
    (r'eye drops?|ear drops?|nasal drops?|drops?', 'drops'),
    (r'injection|infusion|inj|vial|ampoule|powder for injection', 'injection'),
    (r'ointment', 'ointment'),
    (r'mouth ?wash|gargle', 'other'),
    (r'transdermal patch|transdermal|patch', 'other'),  # schema has no patch value
    (r'cream|gel|lotion|lacquer|nail|paint|spray', 'cream'),
    (r'capsules?|caps?', 'capsule'),
    (r'tablets?|tabel|tabs?|lozenges?|chewable|dispersible|sachet|granules?|powder', 'tablet'),
]
FORM_ENUM_RE = [(re.compile(r'\b(' + p + r')\b', re.I), f) for p, f in FORMS]
# first dosage-form keyword position decides where the "name part" ends
KEY = re.compile(r'\b(orally disintegrating strips?|dry syrup|oral suspension|powder for (?:injection|inhalation)|tablets?|tabel|tabs?|capsules?|caps?|rotacaps?|mouth ?wash|injection|infusion|syrup|suspension|solution|oral liquid|oral drops?|eye drops?|ear drops?|nasal drops?|drops?|cream|ointment|gel|lotion|lacquer|inhaler|inhalation|respules?|lozenges?|powder|sachet|granules?|patch|spray|vial|ampoule|paint|liquid)\b', re.I)
REL = [
    (r'prolonged[- ]release|sustained[- ]release|\bsr\b', 'SR'),
    (r'extended[- ]release|\ber\b|\bxr\b|\bxl\b', 'ER'),
    (r'modified[- ]release|\bmr\b', 'MR'),
    (r'controlled[- ]release|\bcr\b', 'CR'),
    (r'gastro[- ]?resistant|enteric[- ]coated|delayed[- ]release|\bdr\b|\bec\b', 'DR'),
]
RELWORDS = r'prolonged[- ]release|sustained[- ]release|extended[- ]release|modified[- ]release|controlled[- ]release|gastro[- ]?resistant|enteric[- ]coated|delayed[- ]release|prolonged|sustained|release|retard|depot'
STR = re.compile(r'(\d+(?:[.,]\d+)?(?:\s*[-:/]\s*\d+(?:\.\d+)?)?)\s*(mg|mcg|µg|ug|gm|g|iu|units?|k au|au|%\s*(?:w/v|w/w|v/v)?|ml)(?![a-z])', re.I)
PER = re.compile(r'(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|ug|gm|g|iu|units?)\s*(?:per|/)\s*(\d+(?:[.,]\d+)?)?\s*(ml)\b', re.I)
SALTWORDS = r'hydrochloride|hcl|sodium|potassium|calcium|magnesium|besilate|besylate|maleate|succinate|tartrate|fumarate|phosphate|sulphate|sulfate|acetate|citrate|mesylate|bromide|dipropionate|propionate|erbumine|olamine|trihydrate|hydrate|anhydrous|monohydrate|sesquihydrate|nitrate|oxalate|lactate|gluconate|disodium|dihydrate|benzoate|hydrobromide'
NOISE = re.compile(r"generic name of item|unit size|\bip\b|\bbp\b|\busp\b|\(for im use\)", re.I)


def norm_unit(u):
    u = u.lower().replace(' ', '')
    if u.startswith('%'):
        return '%'
    return {'gm': 'g', 'µg': 'mcg', 'ug': 'mcg', 'unit': 'IU', 'units': 'IU', 'iu': 'IU', 'kau': 'AU', 'au': 'AU'}.get(u, u)


def strength_of(text):
    """(value, unit) of the first strength in text. 'X mg per N ml' becomes the concentration X/N 'mg/ml'
    (so 125 mg per 5 ml == 25 mg per ml); otherwise the plain STR match. None if no strength."""
    m = PER.search(text)
    if m:
        qty = float(m.group(3).replace(',', '.')) if m.group(3) else 1.0
        val = float(m.group(1).replace(',', '.')) / qty if qty else 0
        return ('%.4f' % val).rstrip('0').rstrip('.'), norm_unit(m.group(2)) + '/ml'
    m = STR.search(text)
    return (m.group(1).replace(',', '.'), norm_unit(m.group(2))) if m else None


def release_of(s):
    for p, r in REL:
        if re.search(p, s, re.I):
            return r
    return 'IR'


def form_of(s):
    for rx, f in FORM_ENUM_RE:
        if rx.search(s):
            return f
    return ''


def base_name(n):
    """join helper only: strip salt words so 'Metformin Hydrochloride' ~ 'Metformin'. NOT a salt_id."""
    n = re.sub(r'\([^)]*\)', ' ', n.lower())
    n = re.sub(r'\b(' + SALTWORDS + r')\b', ' ', n)
    n = re.sub(r'[^a-z0-9 \-]', ' ', n)
    return re.sub(r'\s+', ' ', n).strip()


def clean_name(n):
    n = re.sub(r'\((?:' + RELWORDS + r')[^)]*\)', ' ', n, flags=re.I)
    n = re.sub(r'\b(' + RELWORDS + r')\b', ' ', n, flags=re.I)
    n = NOISE.sub(' ', n)
    n = re.sub(r'\b(paediatric|pediatric|transdermal|oral|ophthalmic|nasal|adult)\b', ' ', n, flags=re.I)  # descriptors, not part of the salt name
    n = PER.sub(' ', n)
    n = STR.sub(' ', n)
    n = re.sub(r'per', ' ', n, flags=re.I)
    n = re.sub(r'[\(\)\[\]]', ' ', n)
    return re.sub(r'\s+', ' ', n).strip(' ,-+&')


def parse(raw, extra_strength_text=''):
    s = NOISE.sub(' ', raw)
    s = re.sub(r'\s+', ' ', s).strip()
    pack = ''
    m = re.search(r"(\d+)\s*'s", s)
    if m:
        pack = m.group(1)
    m = KEY.search(s)
    form = form_of(s)
    release = release_of(s)
    head = s[:m.start()] if m else s
    tail = s[m.end():] if m else ''
    comps = []
    head_strs = list(STR.finditer(head))
    if head_strs:  # FDC style or "Name 500mg Tablets": strengths inline in the head
        parts = re.split(r'\s+(?:and)\s+|\s*\+\s*|\s*,\s*(?![^()]*\))', head, flags=re.I)
        for p in parts:
            ms = strength_of(p)
            nm = clean_name(p)
            if nm and ms:
                comps.append((nm, ms[0], ms[1]))
            elif nm:
                comps.append((nm, '', ''))
    else:  # "Name Tablets IP 500 mg"
        parts = re.split(r'\s+(?:and)\s+|\s*\+\s*', head, flags=re.I)
        ms = strength_of(tail + ' ' + extra_strength_text)
        if len(parts) == 1:
            nm = clean_name(head)
            if nm:
                comps.append((nm, ms[0] if ms else '', ms[1] if ms else ''))
        else:  # combination with a "(5/2 mg)" style tail
            nums = re.search(r'\((\d+(?:\.\d+)?(?:\s*/\s*\d+(?:\.\d+)?)+)\s*(mg|mcg|g)\b', tail, re.I)
            vals = [v.strip() for v in nums.group(1).split('/')] if nums else []
            names = [clean_name(p) for p in parts]
            for i, nm in enumerate(names):
                ok = nums and len(vals) == len(names)
                comps.append((nm, vals[i] if ok else '', norm_unit(nums.group(2)) if ok else ''))
    status = 'ok'
    if not comps:
        status = 'no_components'
    elif any(not c[1] for c in comps):
        status = 'missing_strength'
    elif not form:
        status = 'no_form'
    if any(len(c[0]) < 3 for c in comps):
        status = 'bad_name'
    return dict(components=comps, dosage_form=form, release_type=release, pack=pack, parse_status=status)


def comp_str(comps):
    return ' + '.join(f'{n}:{v}:{u}' for n, v, u in comps)
