"""Write data/pharmacist_review_salts.csv from salts.json + the JA split: one row per salt, evidence filled in,
reviewer columns blank. Run from the project folder."""
import csv, json
S = json.load(open('data/salts.json', encoding='utf-8'))['salts']
ja = [r for r in csv.DictReader(open('data/clean/ja_mrp_split.csv', encoding='utf-8')) if r['product_type'] == 'medicine']
cols = ['salt_id', 'assumed_salt_form', 'base_molecule', 'starter_do_not_substitute', 'jan_aushadhi_single_products',
        'jan_aushadhi_example_names', 'in_nlem_2022', 'nppa_ceiling_formulations', 'salt_note',
        'REVIEW_salt_form_correct (Y/N)', 'REVIEW_correct_salt_if_N', 'REVIEW_do_not_substitute (Y/N)', 'REVIEW_comments', 'REVIEWER_name_and_date']
with open('data/pharmacist_review_salts.csv', 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f); w.writerow(cols)
    for s in S:
        keys = [s['base_molecule']] + s['synonyms']
        ex = [r['raw_text'] for r in ja if ' + ' not in r['components'] and r['base_names'] in keys][:3]
        w.writerow([s['id'], s['display_name'], s['base_molecule'], 'YES' if s['do_not_substitute'] else '', s['jan_aushadhi_single_products'],
                    ' || '.join(ex), 'yes' if s['in_nlem_2022'] else 'not parsed', s['nppa_ceiling_single_formulations'], s['notes'] or '', '', '', '', '', ''])
print(len(S), 'rows -> data/pharmacist_review_salts.csv')
