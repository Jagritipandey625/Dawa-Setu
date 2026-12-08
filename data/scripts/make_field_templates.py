"""Create the field-collection templates in data/field/. Run from the project folder (needs .pylibs for openpyxl).
 - outlet_validation_responses.csv : one row per outlet visit (columns mirror OUTLET_VALIDATION_QUESTIONS.md)
 - pharmacy_stock_template.xlsx    : stock sheet with dropdowns, README and example rows (examples are clearly marked)
Both contain NO patient data fields and NO personal names (roles only)."""
import sys, csv
sys.path.insert(0, '.pylibs')
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation

# ---- responses CSV
cols = ['visit_date', 'outlet_type (govt_hospital|jan_aushadhi|private_pharmacy)', 'outlet_name', 'outlet_id_if_known', 'area_or_pincode',
        'consent_to_note_answers (yes|no)', 'A1_how_stock_tracked', 'A2_software_or_portal_name_exact', 'A3_can_export (yes|no|unsure)',
        'A3_export_formats', 'A4_update_frequency', 'A5_composition_recorded (yes|no|partly)', 'A6_data_sharing_route_exists (yes|no|unsure)',
        'A6_who_decides_role', 'A7_conditions_for_sharing', 'A8_followup_role_and_time',
        'B_edl_copy_obtained (yes|no)', 'B_edl_year', 'B_free_at_opd_notes', 'B_stock_visible_per_counter (yes|no)', 'B_approver_role', 'B_counter_hours',
        'C_software_from_pmbi (yes|no|unsure)', 'C_often_out_of_stock', 'C_willing_to_tap_instock (yes|no|maybe)', 'C_hours', 'C_mrp_check_notes',
        'D_billing_software', 'D_will_share_sheet (yes|no|maybe)', 'D_frequency', 'D_keeps_generics (yes|no)', 'D_ok_public_listing (yes|no)', 'D_hours',
        'overall_integration_route (export|sheet|api|manual|none)', 'interviewer_role', 'free_notes']
with open('data/field/outlet_validation_responses.csv', 'w', newline='', encoding='utf-8-sig') as f:
    csv.writer(f).writerow(cols)

# ---- stock workbook
wb = Workbook()
rd = wb.active; rd.title = 'README'
lines = [
    ('Dawa Setu: pharmacy / Kendra stock sheet', True),
    ('', False),
    ('1 row = 1 product on the shelf. Fill ONLY what you can see or count today. Leave a cell blank if unknown. Never guess.', False),
    ('composition_on_pack: copy the salt and strength PRINTED on the pack (e.g. "Metformin Hydrochloride 500 mg"), not from memory.', False),
    ('release_type: write SR / ER / XR / CR / MR / DR only if the pack says so. Plain tablets = IR. SR and plain are DIFFERENT medicines.', False),
    ('stock_status: IN_STOCK / LOW / OUT / UNKNOWN. quantity_units is optional.', False),
    ('checked_how: counted_on_shelf is the most trustworthy; owner_claim the least.', False),
    ('checked_at: date and time of THIS check. The app will show how old each row is (fresh / estimated / unknown).', False),
    ('Do NOT enter patient names, prescriptions, phone numbers or staff names. checked_by_role only (e.g. "pharmacist", "shop owner").', False),
    ('Rows marked EXAMPLE are format samples with made-up values: delete them before use.', False),
]
for i, (t, b) in enumerate(lines, 1):
    rd.cell(i, 1, t).font = Font(bold=b, size=14 if b else 11)
rd.column_dimensions['A'].width = 120

st = wb.create_sheet('Stock')
heads = ['checked_at (YYYY-MM-DD HH:MM)', 'outlet_id', 'outlet_name', 'product_name_on_pack', 'composition_on_pack', 'dosage_form', 'release_type',
         'pack_size', 'pack_unit', 'mrp_on_pack_inr', 'selling_price_inr', 'stock_status', 'quantity_units', 'expiry_month_year (MM/YYYY)',
         'checked_how', 'checked_by_role', 'notes']
for c, h in enumerate(heads, 1):
    x = st.cell(1, c, h); x.font = Font(bold=True, color='FFFFFF'); x.fill = PatternFill('solid', fgColor='245B49')
    x.alignment = Alignment(wrap_text=True, vertical='center')
    st.column_dimensions[x.column_letter].width = 22
st.column_dimensions['E'].width = 38; st.freeze_panes = 'A2'; st.row_dimensions[1].height = 34
examples = [
    ['EXAMPLE 2026-01-01 10:00', 'EXAMPLE', 'EXAMPLE pharmacy', 'EXAMPLE Brand A 500', 'EXAMPLE Metformin Hydrochloride 500 mg', 'tablet', 'IR', 10, 'tablets', 0, 0, 'UNKNOWN', '', '', 'counted_on_shelf', 'pharmacist', 'delete this row'],
    ['EXAMPLE 2026-01-01 10:00', 'EXAMPLE', 'EXAMPLE pharmacy', 'EXAMPLE Brand B SR 500', 'EXAMPLE Metformin Hydrochloride 500 mg (SR)', 'tablet', 'SR', 10, 'tablets', 0, 0, 'UNKNOWN', '', '', 'counted_on_shelf', 'pharmacist', 'delete this row'],
]
for r, row in enumerate(examples, 2):
    for c, v in enumerate(row, 1):
        st.cell(r, c, v).font = Font(italic=True, color='888888')

ls = wb.create_sheet('Lists')
lists = {'dosage_form': ['tablet', 'capsule', 'syrup', 'suspension', 'injection', 'drops', 'ointment', 'cream', 'inhaler', 'powder', 'other'],
         'release_type': ['IR', 'SR', 'ER', 'XR', 'CR', 'MR', 'DR'],
         'pack_unit': ['tablets', 'capsules', 'ml', 'g', 'units'],
         'stock_status': ['IN_STOCK', 'LOW', 'OUT', 'UNKNOWN'],
         'checked_how': ['counted_on_shelf', 'billing_export', 'phone_call', 'owner_claim']}
for c, (k, v) in enumerate(lists.items(), 1):
    ls.cell(1, c, k).font = Font(bold=True)
    for r, item in enumerate(v, 2):
        ls.cell(r, c, item)
    ls.column_dimensions[ls.cell(1, c).column_letter].width = 18
colmap = {'dosage_form': 'F', 'release_type': 'G', 'pack_unit': 'I', 'stock_status': 'L', 'checked_how': 'O'}
for i, (k, v) in enumerate(lists.items()):
    L = ls.cell(1, i + 1).column_letter
    dv = DataValidation(type='list', formula1=f"=Lists!${L}$2:${L}${len(v) + 1}", allow_blank=True, showErrorMessage=True,
                        errorTitle='Pick from the list', error='Please choose a value from the dropdown.')
    st.add_data_validation(dv); dv.add(f'{colmap[k]}2:{colmap[k]}2000')
for col in ('J', 'K'):  # prices must be numbers >= 0
    dv = DataValidation(type='decimal', operator='greaterThanOrEqual', formula1='0', allow_blank=True, showErrorMessage=True, error='Enter a number (rupees).')
    st.add_data_validation(dv); dv.add(f'{col}3:{col}2000')

# ---- starter checklist: common single-ingredient compositions that have a Jan Aushadhi equivalent (from data/mvp)
import json
P = {p['id']: p for p in json.load(open('data/mvp/products.json', encoding='utf-8'))['products']}
C = json.load(open('data/mvp/compositions.json', encoding='utf-8'))
dns = {x['salt_id'] for x in json.load(open('data/mvp/safety.json', encoding='utf-8'))['do_not_substitute']}
cand = []
for k, v in C.items():
    if not v['has_jan_aushadhi'] or '+' in k.split('|')[0]:
        continue
    first = P[v['product_ids'][0]]
    if first['do_not_substitute']:
        continue
    ja = next(P[i] for i in v['product_ids'] if P[i]['product_type'] == 'jan_aushadhi')
    cand.append((len(v['product_ids']), k, first['components'][0], ja))
# chronic / high-volume salts first (project docs: metformin, atorvastatin, amlodipine, pantoprazole, azithromycin + similar), then by brand count
PRIORITY = ['metformin_hcl', 'atorvastatin_calcium', 'amlodipine_besilate', 'pantoprazole_sodium', 'azithromycin', 'telmisartan', 'glimepiride',
            'losartan_potassium', 'rosuvastatin_calcium', 'clopidogrel_bisulfate', 'ramipril', 'atenolol', 'carvedilol', 'sitagliptin_phosphate']
cand.sort(key=lambda x: (PRIORITY.index(x[2]['salt_id']) if x[2]['salt_id'] in PRIORITY else 99, -x[0]))
ck = wb.create_sheet('Checklist', 1)
hh = ['composition_key (do not edit)', 'composition_on_pack (salt, strength)', 'dosage_form', 'release_type', 'jan_aushadhi_product_code', 'brands_in_our_list',
      'in_stock_any_brand (IN_STOCK|LOW|OUT|UNKNOWN)', 'lowest_price_seen_inr', 'jan_aushadhi_in_stock (IN_STOCK|LOW|OUT|UNKNOWN)', 'checked_at', 'checked_how', 'notes']
for c, h in enumerate(hh, 1):
    x = ck.cell(1, c, h); x.font = Font(bold=True, color='FFFFFF'); x.fill = PatternFill('solid', fgColor='245B49'); x.alignment = Alignment(wrap_text=True)
    ck.column_dimensions[x.column_letter].width = 24
ck.column_dimensions['A'].width = 40; ck.row_dimensions[1].height = 48; ck.freeze_panes = 'A2'
for r, (n, k, comp, ja) in enumerate(cand[:40], 2):
    form, rel = k.split('|')[1], k.split('|')[2]
    vals = [k, f"{comp['salt_name']} {comp['strength_value']} {comp['strength_unit']}", form, rel, ja['jan_aushadhi']['product_code'], n - 1]
    for c, v in enumerate(vals, 1):
        ck.cell(r, c, v)
for col in ('G', 'I'):
    dv = DataValidation(type='list', formula1='=Lists!$D$2:$D$5', allow_blank=True)
    ck.add_data_validation(dv); dv.add(f'{col}2:{col}60')
print('checklist rows:', min(40, len(cand)))
wb.save('data/field/pharmacy_stock_template.xlsx')
print('wrote outlet_validation_responses.csv, pharmacy_stock_template.xlsx')
