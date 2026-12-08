"""Parse the NHSRC 'Essential List for AAM-PHC/UPHC' PDF (primary-care essential medicines, national) -> data/clean/aam_phc_eml.csv
Columns: sno, medicine, therapeutic_category, class (Essential/Desirable). Names only: NO strength/form in this source.
Run from the project folder (needs .pylibs for pypdf)."""
import sys, re, csv
sys.path.insert(0, '.pylibs')
from pypdf import PdfReader
txt = '\n'.join((p.extract_text() or '') for p in PdfReader('data/raw/aam_phc_uphc_eml.pdf').pages)
txt = re.sub(r'Sl\. No\. Medicine Name Therapeutic Catogory Category \(Essential/ Desirable\)\s*', '', txt)
txt = re.sub(r'Sl\. No\. Medicine Name Therapeutic Catogory Category as per \(Essential/ Desirable\)\s*', '', txt)
txt = re.sub(r'(Revised EML for|Essential List for|Desirable List for) AAM-PHC/UPHC\s*', '', txt)
rows = []
for blk in re.split(r'\n(?=\d{1,3}\s*[A-Za-z(\n])', '\n' + txt):
    blk = blk.strip()
    m = re.match(r'(\d{1,3})\s+(.*)$', blk, re.S)
    if not m:
        continue
    body = re.sub(r'\s+', ' ', m.group(2)).strip()
    cls = re.search(r'\b(Essential|Desirable)\s*$', body)
    if cls:
        body, c = body[:cls.start()].strip(), cls.group(1)
    else:
        c = ''
    rows.append((int(m.group(1)), body, c))
CUES = r'\s(?=(?:1\.\s?|Anit|Anesthetic|Oxytocis|Vaccines|Plasma Volume|Opoid|Pain Management|Muscle Relaxant|Anti|Antidote|As per|Cardio|Dermat|Gastro|Intestinal|Medicine|Medicines|Vitamin|Oral Care|Opthal|Ophthal|Ear,|Hormon|Diuretic|Solutions|Non opioid|Opioid|Immuno|Anaesth|Blood|Respir|Local|Skin|Nutrit|Contracept|Uterot|Eye|Disinfect|Oxytocic))'
out = []
for sno, body, c in rows:
    parts = re.split(CUES, body, maxsplit=1)
    out.append((sno, parts[0].strip(), parts[1].strip() if len(parts) > 1 else '', c))
with open('data/clean/aam_phc_eml.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['sno', 'medicine', 'therapeutic_category', 'class', 'source'])
    for r in out:
        w.writerow(list(r) + ['NHSRC Essential List AAM-PHC/UPHC (national, primary care)'])
serials = [r[0] for r in out]
print(len(out), 'rows; serial range', min(serials), max(serials), '; gaps:', sorted(set(range(min(serials), max(serials) + 1)) - set(serials)), '; dup:', len(serials) - len(set(serials)))
print('no class:', sum(not r[3] for r in out), '; no category:', sum(not r[2] for r in out))
