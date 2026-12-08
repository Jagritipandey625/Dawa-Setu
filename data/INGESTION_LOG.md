# Data ingestion log (all files live under /data; nothing outside this folder)

Fetched 2026-12-05 (OSM snapshot timestamp 2026-12-04T19:07:48Z).

| Dataset | Source | File | Rows | Notes |
|---|---|---|---|---|
| Jan Aushadhi product list | PIB PMBJP annexure PDF (till 31.12.2025) https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202626781701.pdf | raw/pib_pmbjp_product_list.pdf -> clean/ja_products.csv | 2,111 | PDF HAS a text layer (D5 resolved). S.No 1..2111 continuous, no duplicate codes. Docs said 2,110; list has 2,111. **No MRP column** (code, name, unit size only). name_part/unit_part split is approximate; use raw_text. |
| NLEM 2022 | https://qps.nhsrcindia.org/sites/default/files/2022-09/nlem2022.pdf | raw/nlem2022.pdf, raw/nlem2022.txt -> clean/nlem2022_medicines.csv | 395 entries | Text layer OK. Official count is 384 medicines; 395 includes sub-entries/duplicates across sections, so dedupe before using as the NLEM flag. forms_strengths_raw is unparsed text (levels P/S/T kept). Spot-checked: metformin, amlodipine, atorvastatin, warfarin OK. |
| NPPA ceiling prices (as on March 2026) | nppa.gov.in/en/therapeuticcategorywiseceilingpricelist (5 category PDFs) | raw/nppa_*.pdf -> clean/nppa_ceiling.csv | 267 | Only 5 categories published here (anti-cancer 131, anti-diabetes 11, anti-HIV 29, anti-TB 30, cardio 66): PARTIAL coverage, e.g. no pantoprazole. Serials contiguous, no dups. Prices are legal MAXIMUMS, not market prices. Spot-check matches Blueprint (metformin 500 Rs 2.07/tab, amlodipine 5 Rs 2.56/tab). formulation_raw = name+form+strength text, still to be split. |
| Lucknow pharmacies | OSM Overpass (amenity=pharmacy, area Lucknow) | raw/lucknow_pharmacies_osm.json -> clean/pharmacies_lucknow_osm.csv | 23 | Very thin coverage: 4 unnamed, 21 without phone. location_verified=False for all. Needs supplementing (Google Places place_id, field visits). |
| PMBI ProductList.aspx | pmbi.co.in | raw/pmbi_ProductList.html | - | JS shell, no table. MRP still missing: need browser download from the portal. |

Scripts: scripts/parse_pmbi.py, scripts/osm_to_csv.py, scripts/parse_nlem.py, scripts/parse_nppa.py (need pypdf in ../.pylibs, local install).
Open: MRP for Jan Aushadhi, Kendra locator list, ABDM facilities, Kaggle names (Tier 0), PubChem/RxClass.

## Name splitting (2026-12-05)
Scripts: scripts/names.py (shared parser), scripts/split_names.py. Outputs in clean/*_split.csv.
Each row gets: components (`name:strength:unit` joined by ` + `), dosage_form, release_type (IR default), pack, base_names, parse_status.

| File | Rows | ok | other statuses |
|---|---|---|---|
| ja_products_split.csv | 2,111 | 1,998 | missing_strength 48, no_form 62, no_components 3 |
| nppa_ceiling_split.csv | 267 | 247 | missing_strength 14, no_form 6 |
| nlem2022_split.csv (one row per form/strength) | 828 | 699 | missing_strength 110, no_form 10, bad_name 9 |

Cross-source join (base name + strength + unit + form + release): 105 of 241 NPPA keys and 241 of 598 NLEM keys match a Jan Aushadhi product.

Known limits (do NOT treat as verified composition):
- `base_names` strips salt words only to LINK lists. It is not a salt_id: "Metformin" (NPPA/NLEM) vs "Metformin Hydrochloride" (JA) still needs a human-reviewed salt table.
- release_type is detected on the whole product text; combinations where only one component is SR/DR are labelled with a single release type. Review FDCs.
- Non-ok rows (vitamins, "NFI", liquids per 5 ml, bad NLEM names like "Piperacillin (A) + Tazobactam (B)") are left unresolved on purpose.
- All of this is regex heuristics; spot-check a random 50 rows per file before use.

## salts.json (draft) — 2026-12-05
- Script: `data/scripts/build_salts.py` -> `data/salts.json` (58 curated salts, all `salt_form_confirmed:false`, `status:draft_unverified`).
- Salt forms are from general knowledge, NOT packs. A pharmacist must confirm each before the matcher uses it. The 8 do-not-substitute entries are the docs' illustrative starter list.
- Computed from our data (single-ingredient rows only): NLEM parsed 35/58, Jan Aushadhi 56/58, NPPA ceiling 19/58.
- Not in Jan Aushadhi: clavulanate_potassium (combo-only), levothyroxine_sodium.
- Names differ across sources, so aliases are handled: Frusemide=furosemide, Olmesartan Medoxomil, Lithium Carbonate, aspirin/acetylsalicylic acid, amoxicillin/amoxycillin.
- KNOWN GAP: the NLEM parser misses entries where the section number and name share a line (e.g. "10.1.4 Metoprolol", "15.1 Furosemide"). The raw-text field `nlem_raw_text_mentions` shows these are in NLEM although `in_nlem_2022` is false (furosemide, metoprolol, atenolol...). Fix parse_nlem.py before relying on `in_nlem_2022`.
- metoprolol (succinate/tartrate) and diclofenac (sodium/potassium) share one base_molecule, so their Jan Aushadhi counts are the same and not split by salt yet.

## NLEM parser fix — 2026-12-05
- `parse_nlem.py`: (1) join a "code + name" line with the next line when the level code (P,S,T) is on its own line (e.g. Metoprolol); (2) allow one-dot codes like 15.1 (Furosemide, Cholecalciferol, Adrenaline).
- Relaxing the code pattern also matched `27.5 Oxygen`, which swallowed the Alphabetical Index appendix (inflated rows to 1362). Fixed by cutting the text at 'Alphabetical List of Medicines'.
- NLEM entries 395 -> ~433 (new medicines include Metoprolol, Furosemide, Diltiazem, Labetalol, Cholecalciferol, Calcium carbonate, Sodium valproate). `nlem2022_split.csv` now 938 segment rows (786 ok, 128 missing_strength, 14 no_form, 10 bad_name). `salts.json` regenerated: in NLEM 39/58.
- Still unchecked: whether every NLEM medicine is captured; compare against the PDF's own count.

## Jan Aushadhi MRP — 2026-12-05
- Source: https://www.pmbi.co.in/ProductList.aspx (public, ASP.NET WebForms). The page is not a JS shell after all: a search POST (with the page's hidden VIEWSTATE fields) returns the full table. Empty search and "Export to PDF" return nothing/a fake PDF, so the scraper searches the digit '0','1','2' (drug codes contain digits) and merges by drug_code.
- Script: `data/scripts/scrape_pmbi_mrp.py` -> `data/clean/ja_mrp.csv` (drug_code, name_raw, unit_size, mrp_inr). 2,453 rows = the site's own stated total (asserted). 3 requests, 1 s apart.
- Join: all 2,111 PIB drug codes exist in PMBI; 342 PMBI-only products (newer than the PIB list). Join `ja_products*.csv` to `ja_mrp.csv` on drug_code.
- 353 rows have MRP 0.00 — the site says "Zero MRP products are under process". Treat as price UNKNOWN, never as free.
- MRP is the Jan Aushadhi retail MRP per unit_size pack. Not verified against any Kendra's actual shelf price.
- Names in ja_mrp.csv are not yet split (salt/strength/form). The 342 new products need running through names.py.

## Jan Aushadhi Kendras, Lucknow — 2026-12-05
- Source: https://www.pmbi.co.in/KendraDetails.aspx (WebForms: state postback -> district list -> Search).
- Script: `data/scripts/scrape_kendras.py "UTTAR PRADESH" "LUCKNOW"` (reusable for any state/district) -> `data/clean/ja_kendras_lucknow.csv`: 212 Kendras, all status "Functional", 212 unique store codes, 42 distinct pincodes.
- Columns: store_code, district, state, address, pincode, status. The contact-person column is deliberately NOT stored (individuals' names, not needed).
- Limits: addresses are as published and often run words together ("StoreShop NoLGF 10B…"); NO latitude/longitude, so distance ranking needs geocoding (not done). Hours and stock are not published here. "Functional" is the portal's label, not a check that the shop is open today.
- The district value is just "LUCKNOW". Rural/neighbouring-district Kendras are not included.

## Split of PMBI MRP names (all 2,453; incl. the 342 new) — 2026-12-05
- `split_names.py` now also writes `data/clean/ja_mrp_split.csv` (columns as ja_products_split + unit_size, mrp_inr, product_type). Join to other lists by drug_code.
- The 342 products not in the PIB list = 319 devices/consumables + 23 medicines. PMBI drug_code >= 5000 is a device/consumable line (sutures, cannulas, catheters, diapers, condoms, gloves, test kits, braces, glucometers); NO PIB-list product has code >= 5000. These are tagged `product_type=device_consumable` and `parse_status=not_a_medicine` (no salt/strength/form; not counted as parse failures).
- Medicines (2,134 rows): 2,017 ok, 50 missing_strength, 64 no_form, 3 no_components. The 23 new medicines include Levo-Thyroxine Sodium 100 mcg (code 500: a do-not-substitute drug that IS sold under Jan Aushadhi), Clarithromycin, Itraconazole 100/200, Tolvaptan, Zoledronic acid, and several metformin SR + voglibose combinations.
- Re-parsing the 2,111 overlapping products from PMBI wording changed 23 of them vs the PIB wording. Most are PMBI being cleaner (e.g. no stray "w/w", release type now SR/ER for Repaglinide+Metformin and Dapagliflozin+Metformin). Real SOURCE DISAGREEMENTS to verify on a pack: code 1615 Erythromycin Estolate (PIB) vs Erythromycin Stearate (PMBI); code 2517 Citicoline 100 ml (PIB) vs 500 mg (PMBI); codes 2377-2379 Madhu Makshik Glass vs PET bottle. `ja_products_split.csv` is kept as the PIB view; prefer PMBI for new work.
- `salts.json` now reads Jan Aushadhi from ja_mrp_split (medicines only); aliases added for Levo-Thyroxine and the source typo "Levocetrizine". Jan Aushadhi coverage 57/58 (only clavulanate_potassium has no single-ingredient product).

## Geocoding — 2026-12-05
- Pharmacies (OSM, 23): already have exact OSM node coordinates, all inside Lucknow; nothing to geocode. 4 unnamed, 2 with phone, 1 with opening hours. Two different shops share one point (probably one building). `location_verified=False`.
- Kendras (212): `geocode_kendras.py` (Nominatim/OSM, 1 req/s, generic User-Agent, 597 queries cached in `data/raw/nominatim_cache.json`, only public shop addresses sent) then `validate_kendra_geo.py` -> `data/clean/ja_kendras_lucknow_geo.csv`.
- The raw addresses are messy, so street-level matching mostly failed. Validation rejects any match >5 km from its own pincode centroid (30 were wrong same-name matches) and demotes it to the pincode centroid.
- FINAL QUALITY: address 3 (~0.2 km), locality 65 (~1.5 km), pincode 138 (several km), pincode_median 2, failed 4 (no coordinates). Columns: lat, lng, geo_quality, error_radius_km, geo_note, location_verified (all False).
- The 4 failed + 2 median rows are rural Lucknow-district places (Mohanlalganj 226301, Mirjaganj/Kasmandi 226102, Itaunja 226203, 226104); my bounding box (lat 26.70-27.05) may also exclude Mohanlalganj. Do not show these as "near me".
- USE: good enough to rank Kendras into rough distance bands, NOT to promise "300 m away". Before the demo, hand-verify the 5-10 Kendras the demo patient will see (e.g. on Google Maps) and set location_verified=True for those.

## Parser spot-check + fixes — 2026-12-05
- Method: seeded random sample (30 Jan Aushadhi, 14 NLEM, 14 NPPA 'ok' rows) read against the raw text. Most were correct. Defects found and fixed in `names.py` / `split_names.py`:
  1. Liquids/injections lost their volume: "125 mg per 5 ml" was stored as 125 mg (149 JA rows; ~60 NPPA; ~210 NLEM "mg/mL"). Now normalised to concentration, e.g. `25:mg/ml`, so 125 mg/5 ml == 25 mg/ml across sources. NOTE: the schema's unit enum has `mg/5ml` but no per-ml unit for injections: map x5 on export or extend the enum.
  2. Transdermal patches were typed `cream` (6 rows) -> now `other` (schema has no patch value).
  3. Descriptor words leaked into names ("Paracetamol Paediatric", "Diclofenac Transdermal") and would break joins; stripped (word-boundary safe: "Doral" untouched).
  4. NLEM level codes (P,S,T) leaked into names ("Labetalol P,S,T"); stripped.
- Before/after diff of all four split files: no row changed parse_status; ~140 JA, 62 NPPA, 213 NLEM rows changed strength/form only.
- KNOWN, NOT FIXED: (a) "units" is mapped to IU, but some drugs (e.g. bleomycin) use non-IU units: needs a per-drug unit check; (b) concentrations that do not divide evenly (e.g. 100 mg/3 ml = 33.3333) are rounded to 4 decimals (consistent across sources, but not pretty); (c) the sample is small (58 rows): this is a spot-check, not a validation.

## Pharmacist review sheet — 2026-12-05
- `data/scripts/make_pharmacist_sheet.py` -> `data/pharmacist_review_salts.csv` (58 rows, UTF-8 with BOM so Excel opens it). Evidence columns are filled from our data (Jan Aushadhi example names, NLEM/NPPA presence); REVIEW_* columns are blank for the pharmacist: salt form correct Y/N, correct salt, do-not-substitute Y/N, comments, name+date.
- Nothing in salts.json changes until a pharmacist fills this in. The do-not-substitute column starts as the docs' illustrative 8 only; the pharmacist should ADD drugs they consider narrow-therapeutic-index, not just confirm these.
- "in_nlem_2022 = not parsed" means the parser found no entry; for 16 salts the raw NLEM text also has no mention (genuinely absent).

## Kaggle Tier-0 name index — 2026-12-05
- Sources (manual browser download by the user, no credentials shared; zips + extracted CSVs in `data/raw/kaggle_az|kaggle_250k|kaggle_11k/`): (1) A-Z Medicine Dataset of India, 253,973 rows; (2) 250k Medicines (substitutes/side effects), 248,218 rows; (3) Medicine Details (1mg), 11,825 rows. LICENCE NOT RECORDED: the user was asked to read each Kaggle licence page; the data is a scrape of 1mg (commercial site). Fine for the hackathon demo; get the question answered before showing it to a government department.
- Script: `data/scripts/build_tier0.py` -> `data/clean/tier0_names.csv` (253,973 rows from the A-Z file only): tier0_id, name, name_norm, manufacturer, pack_label, price_inr_scraped, discontinued, name_is_ambiguous, source=kaggle_az_1mg_unverified. NO composition is written (plan rule). 
- Profile: all rows 'allopathy'; 7,905 discontinued; 4 zero prices; 249,149 distinct normalised names; 2,017 names are AMBIGUOUS (same name, different manufacturer or composition) -> flagged name_is_ambiguous; a brand tap on those cannot be trusted to identify one product.
- The source holds at most 2 composition columns, so combinations of 3+ ingredients are silently truncated. This is a concrete reason composition from it must never feed components[].
- Cross-checks: 250k file has 222,664 distinct names, 221,259 also in A-Z; 11k file has 11,498 names, 11,222 in A-Z (276 only in 11k). The A-Z file is a near-superset; the other two add no names worth ingesting (side effects/uses/substitutes are not needed and the substitutes are scraped, not verified).
- Salt coverage (active single-ingredient brands whose composition names the molecule): all 58 salts except clavulanate (combo-only, expected) have >=13 brands. Brands use different names than the generic: levothyroxine = "Thyroxine" (Eltroxin etc., 315 brands), cholecalciferol = "Vitamin D3". Both added as synonyms in build_salts.py; the matcher must map Thyroxine -> levothyroxine_sodium.
- Prices are 1mg scrape values, not NPPA/MRP-verified: never display them as a price without that caveat.

## MVP product pack — 2026-12-05
- DECISION (user): hackathon MVP, no official/pharmacist verification now; pre-collected data is allowed at finals. So rows are `status: demo_unverified` (a schema extension; NEVER `verified`, which would claim a pharmacist checked it). The app's demo mode must include `demo_unverified` and show a "demo data, not pharmacist-verified" label. When verification happens later, flip rows individually.
- Script: `data/scripts/build_products.py` -> `data/mvp/products.json` (37,987 products: 283 Jan Aushadhi + 37,704 brands), `compositions.json` (883 composition keys, product_ids cheapest-first), `safety.json` (8 starter do-not-substitute salts; 1,190 products flagged; lasa_groups empty), `excluded_report.csv`.
- Scope is the 58 curated salts only. Of 2,134 Jan Aushadhi medicines, 283 qualify; 1,713 are excluded as molecule-not-in-the-58, 64 no form, 50 no strength, 16 ambiguous salt (plain Diclofenac/Metoprolol: never guessed), 3 no components, 3 non-numeric.
- Brands: all active (non-discontinued) A-Z brands whose composition resolves to the 58 salts. 2-component brands only if the 11k file confirms exactly 2 components (the A-Z file truncates at 2). Brand release type comes from the NAME; the four PPIs (pantoprazole, rabeprazole, esomeprazole, omeprazole) oral solids are ASSUMED DR (noted per row). Aspirin is NOT assumed: Jan Aushadhi lists it gastro-resistant while brand names do not say so, so brand aspirin has no Jan Aushadhi link (safe miss).
- Tested: Glycomet 500 SR keeps an SR key; PAN 40 (DR) links to Jan Aushadhi; Telma 40, Amaryl 1 link to Jan Aushadhi; Eltroxin/Thyronorm stop with "do not substitute". 29,497 of 36,x non-DNS brand products have a Jan Aushadhi alternative; ~7,000 do not.
- Strength units extend the schema enum: `mg/ml`, `mcg/ml`, `IU/ml`, `g/ml` (liquids/injections, exact concentration). Map to `mg/5ml` (x5) if the app insists on the schema enum.
- Size: products.json 37 MB raw (compressible); consider shipping a lite file or SQLite for the PWA.
- Not built: Hindi aliases (aliases are Latin variants only), schedule (H/H1/X all 'unknown'), lasa_groups, packs per brand beyond the A-Z label.
- QA (plan section 7): mrp null/<=0 on 16 rows; 38 rows were >10x/<1/10 of their salt+form median price, mostly Jan Aushadhi generics vs brands (the real saving, not an error).

## Government medicine lists + Lucknow hospitals — 2026-12-05
- UP state Essential Drug List: NOT FOUND publicly. Searched UP NHM / UPMSCL / CAG; upmsc.in (named in a UPMSCL job ad, unverified) does not resolve from here; guessed domains also failed. Only evidence of its size: a CAG audit (year to Mar 2018) says UP's EDL had 498 drugs for CHCs, 809 for District Hospitals, 859 for DWHs/JHs (dated). The real UP list must come from the hospital / NHM UP / UPMSCL.
- Collected instead (national, official, NHSRC): 
  * `data/raw/aam_phc_uphc_eml.pdf` -> `data/clean/aam_phc_eml.csv` via `parse_aam_eml.py`: 179 medicines (132 Essential + 47 Desirable) for AAM-PHC/UPHC primary care. Counts verified against the MoHFW letter of 11 May 2026 (revised EML: SHC 113, PHC 179 = 132+47, CHC 301 = 270+91 in the letter's table). Names + therapeutic category only (no strength/form). Serial numbers restart at 1 for the Desirable list (not duplicates).
  * `data/raw/nhsrc_facility_wise_edl.pdf` (46 pp, "Facility-wise EDL based on NLEM 2015", per level SC/PHC/CHC/SDH/DH) and `nhsrc_revised_eml_letter_2026.pdf` (cover letter only; the CHC/SHC annexure is not in it). Kept RAW and UNPARSED: based on the older NLEM 2015 and a messy table layout; NLEM 2022 (already parsed) is the better base.
  * Note: the revised CHC (301) and SHC (113) lists are referenced as "Annexure A" but I did not obtain them; the district hospital list is not in these files.
- ABDM Health Facility Registry: only a search portal (facility.abdm.gov.in) was found; no documented bulk/CSV download. NOT collected. A person can search it by district in a browser.
- Hospitals: `data/raw/lucknow_hospitals_osm.json` (Overpass, same Lucknow area as the pharmacy query) -> `data/clean/hospitals_lucknow_osm.csv` via `osm_hospitals_to_csv.py`: 328 hospital/clinic entries; 8 unnamed. OSM tags ownership on only ~4%, so `ownership_guess` is a strict name match: 15 government_likely (KGMU, Queen Mary, Balrampur, RML/Lohia (listed twice), SGPGI, Civil/SPM hospital, Jhalkari Bai, CGHS, Railway, Cantonment, CHC Indira Nagar, 2 generic 'Government Hospital'), 313 unknown (NOT 'private'). ownership_verified=False everywhere.
- Limits: OSM is clearly incomplete for government facilities (only 1 CHC found for a district with many CHC/PHCs). Coordinates of the 5 big hospitals look right against known locations but are not verified.
- Process slip: one attempted shell command wrote a temp file to /tmp (maps to C: on this machine) and was blocked; nothing was written there. All data stays under the project folder.

## Field-collection kit — 2026-12-05 (`data/field/`, built by `scripts/make_field_templates.py`)
- `OUTLET_VALIDATION_QUESTIONS.md`: opening line + questions for the 4 planned visits (1 govt hospital, 1 Jan Aushadhi Kendra, 2 private pharmacies): what stock system they use, whether they can export or give API access, who approves sharing. English with Hindi lines; the Hindi is a DRAFT and needs a native-speaker read. Staff are recorded by role, never by name; no patient data.
- `outlet_validation_responses.csv`: one row per visit (36 columns mirroring the questions).
- `pharmacy_stock_template.xlsx`: README, Checklist (40 pre-filled compositions that have a Jan Aushadhi equivalent, chronic salts first), Stock (dropdowns for form/release/pack unit/status/how-checked, numeric price validation, 2 clearly-marked EXAMPLE rows) and Lists. Opens in Excel or imports into Google Sheets. Stock freshness (fresh/estimated/unknown) is computed later from `checked_at`.
- openpyxl installed into `.pylibs` only (no pip cache, temp kept in project, nothing on C:).

## Public-side sweep (NPPA full list, licensing, schedules) — 2026-12-05
- NPPA: the Therapeutic Category page offers only the 5 PDFs I already had (131+11+29+30+66 = 267 rows). The full list is NPPA's "Compendium of Prices": the 2026 edition is a live dashboard on a separate NPPA system (nppaipdms.gov.in), NOT a downloadable file. The only file is the 2022 edition. NPPA says 935 scheduled formulations have fixed prices as of 1.12.2025.
- Collected `data/raw/nppa_compendium_2022.pdf` (31 pp, "updated as on 10.08.2022") -> `data/clean/nppa_compendium_2022.csv` via `parse_nppa_compendium.py`: 998 rows, 799 parse_quality=ok, 199 'check' (wrapped columns confuse the parser: e.g. metformin rows have no form/strength). Each row keeps its S.O. number and notification date (almost all 2022). STALE: NPPA revises ceilings every April (WPI), so these are NOT current legal maxima. Always show the date; never present as today's limit. Only use quality=ok rows, and treat as an approximate reference.
- Pharmacy licensing: no downloadable list of licensed retail drug sellers found. UP FSDA licenses them through its own portal (unverified: fsdaup.gov.in); UP has ordered every retail pharmacy to publish its own website with licence details, so no consolidated public list. Not collected. Pharmacy locations remain OSM-only (23) + Kendras (212).
- Schedule H/H1/X: no consolidated official list found by search (CDSCO Drugs Rules page holds the rules; secondary lists on Wikipedia/Medindia are dated). `schedule` stays 'unknown' for every product. Note a reported change moving gabapentin, zopiclone, flupentixol and carisoprodol to H1 (unverified date): schedules change, so do not hard-code from a blog.

## Salt enrichment (PubChem + RxNorm/RxClass) — 2026-12-05
- Script `data/scripts/enrich_salts.py` -> `data/salts_enrichment.json` and `data/clean/salts_enrichment.csv` (58 rows; responses cached in `data/raw/salt_enrichment_cache.json`; only drug names sent, generic User-Agent). `salts.json` is NOT modified (build_salts.py regenerates it); join on salt_id.
- PubChem: 58/58 resolved by the FULL salt name (formula, molecular weight, CID); CAS for 57 (none for pantoprazole sodium). I recognised nearly all CAS numbers as correct, EXCEPT ibuprofen (58560-75-1 looks wrong; ibuprofen's usual CAS is 15687-27-1). `cas` holds the first 3 PubChem CAS-like synonyms, so the first is not guaranteed to be the main one: verify before displaying.
- "salt_form_matched=True" only means PubChem has a compound with that name. It does NOT confirm the Indian product uses that salt; the salt forms remain the unconfirmed assumptions in salts.json.
- Formula oddities: atorvastatin/rosuvastatin calcium formulas cover 2 drug molecules + Ca (2:1 salts); teneligliptin hydrobromide resolves to the hemipentahydrobromide dimer (C44H65Br5N12O2S2); azithromycin is the anhydrous form (Indian products are often the dihydrate).
- ATC: RxClass links an ingredient to every class of every product containing it (combination, topical and other-use classes), and returns levels 1-4 only (no 7-character drug codes). My first attempt picked a "primary" automatically and was WRONG for many (metformin -> combinations, HCTZ -> renin inhibitors, diclofenac -> dermatologicals), so the primary is now deliberately BLANK (`atc_primary_code_CHOOSE_MANUALLY`) and all candidates are listed. 56/58 have candidates; none for teneligliptin and clavulanate. The right class (e.g. A10BA Biguanides, C10AA statins, M01AB) is in each candidate list, but a person must pick it. ATC is informational only: no matching logic depends on it.

## ABDM drug codes (CDCI) access check — 2026-12-05
- Found: ABDM National Drug Registry is built on C-DAC/NRCeS "Common Drug Codes for India" (CDCI), a SNOMED CT national extension. Release notes (Aug 2026) saved in `data/raw/nrces_docs/` with the NRCeS landing pages. NO DATA FILES downloaded and nothing registered.
- Access: two packages (Terminology Integrated Package = SNOMED extension needing the International release; Flat Files Package = simpler). Both go to SNOMED CT AFFILIATE LICENSEES via SNOMED's MLDS, under the SNOMED CT Affiliate License (nrces.in/services/national-releases#drug_codes). Help contact in the notes: nrc-help@cdac.in. nrces.in/download returns 403.
- Contents (Aug 2026 notes): 93,911 branded + 10,305 generic medicines incl. the International edition; 72,284 product names; scope covers NLEM 2015 and 2022 and (per the truncated scope text) the PMBJP/Jan Aushadhi list; contributors include AIIMS and 1mg. Modeled to ISO IDMP (dose form, route, unit of presentation).
- NOT verified: licence cost/eligibility for a student team, approval time, redistribution limits (likely cannot ship the data inside a public repo/app), hackathon use. The registrant must be a person/organisation: not done on the user's behalf.

## Government facilities + outlets (issue #13) — 2026-12-08
- New raw (public, OpenStreetMap via Overpass, generic User-Agent, script `scripts/data/fetch_osm.py`):
  - `data/raw/osm_health_centres_lucknow.json` (96 elements, broad name query for PHC/UPHC/CHC/Urban Health Centre).
  - `data/raw/osm_pharmacies_extra_lucknow.json` (37 elements: pharmacy + chemist + medical_supply + "medical store"-type names).
  - One Overpass call answered 502; the script now retries. The health-centre file was saved from an identical earlier call.
- `scripts/data/curate_govt_facilities.py` -> `data/clean/govt_facilities_lucknow.csv`: **74 facilities** — MC 2 (KGMU, Queen Mary),
  DH 9 (Balrampur, SPM Civil, RML Combined, Lokbandhu, Rani Laxmi Bai, Ram Sagar Mishra 100-bed, Bhau Rao Deoras, Jhalkari Bai,
  Avanti Bai), CHC 12, PHC/UPHC 51. Level by name rules (`level_basis` column). Excluded: SGPGI (autonomous, paid), CGHS / ESIC /
  Railway / Cantonment (central schemes), TB hospital, generic or duplicate names, and Deva / Kursi / Nawabganj / Sharifabad
  (Barabanki district).
- `low_cost_on_campus` (6 facilities, sourced only): KGMU HRF counters (Amar Ujala, 7 Dec 2025); Jan Aushadhi Kendras whose PMBI
  address names the hospital: PMBJK03980 Balrampur, PMBJK03981 RML, PMBJK03982 SPM Civil, PMBJK03985 "R. N. Joint Hospital,
  Kanpur Road" (Lokbandhu Raj Narain), PMBJK03992 "100 beded hospital BKT" (Ram Sagar Mishra). Those Kendras are placed at the
  hospital (0.3 km accuracy) in the outlet file.
- Hindi names only for the 11 large hospitals, written by the team (`name_hi_source = team (unverified)`); health centres have none yet.
- `scripts/data/build_outlets.py` -> `public/data/outlets.json` (app `Outlet` shape): 74 govt + 208 Kendras (4 without a usable
  geocode skipped) + **21 private** pharmacies.
- KNOWN GAP: OSM knows very few Lucknow private pharmacies (21 usable after removing unnamed/generic names, Kendras, dispensaries,
  surgical-supply and delivery-only entries). We keep only real shops; no invented pharmacies. Improve later with field visits or a
  licensed-seller list if one becomes public.
- Nothing in the earlier collected files was changed.

## Realistic demo data (issue #14, CSV part of #36) — 2026-12-08
- Mentors confirmed dummy data is allowed (docs/DECISIONS.md D2). Everything below is **demo data**, generated by
  `scripts/data/make_demo_data.py` (stdlib, seed 20261208, byte-identical re-runs), tagged `kind: "demo"` / `_demo: true`,
  and labelled "Demo" in the app. It is built ON the collected real data (products, compositions, NLEM levels, real outlets);
  no collected file is changed. Rules and the public facts behind each distribution: PLAN §5.0 and §5.4, and the script header.
- Outputs: `public/data/stock.demo.json` (D1 govt counter / D2 Kendra / D3 private stock, compact rows, ~58k rows, 256 KB gz),
  `public/data/radar.seed.json` (D5, ~1,530 anonymous taps over 14 days with 5 hotspots), `data/demo/sheets/*.csv` (D4, three
  sample outlet sheets in the field-template columns + `medicine_id`: the real on-campus Kendra PMBJK03980 at Balrampur Hospital,
  Balrampur's dispensing counter, and the nearest real private pharmacy), `data/demo/nsq_demo.json` (D6, two NSQ-format rows +
  two demo strips; manufacturers are fictional and were checked against our product list and a web search),
  `data/demo/demo_cases.json` (the scripted demo path for #30/#47), `data/demo/DEMO_DATA_SUMMARY.md` (counts and mixes).
- Free-list levels: interim exact lookup against NLEM 2022 rows (89 of 93 NLEM-flagged compositions matched; the 4 aspirin keys
  fall back to CHC+). Replaced automatically by `public/data/free_lists.json` once #10 lands.
- Demo-path findings for #30: pantoprazole 40 **tablet** is not on NLEM (only the injection), so it is shown as "not on the free
  list -> Jan Aushadhi"; metformin 500 **SR** is not on NLEM (500 IR is), which is the SR != IR story.
- Sample sheet times are absolute (`--anchor`, default 2026-12-09 13:00 IST). Re-run with the real demo slot before importing
  the CSVs into Google Sheets (#36).

## Free lists by facility level (issue #10) — 2026-12-09
- `scripts/data/build_free_lists.py` -> `public/data/free_lists.json` (+ `data/free_lists_unmatched.csv`, every unmatched row with its reason).
- NLEM 2022 levels P -> PHC/CHC/DH/MC, S -> CHC/DH/MC, T -> MC; salt names resolved with the same rule as the product builder (one curated salt or nothing).
- Coverage of our 883 composition keys (exact): SC 0, PHC 75, CHC 89, DH 89, MC 96. 976 source rows unmatched (853 are molecules outside our 58 salts).
- PPI oral solids read as delayed-release (same documented rule as the product list): 12 entries carry `note: release_assumed_dr` (e.g. omeprazole 20 mg capsule).
- NHSRC AAM-PHC EML has names only: added as a second PHC source on keys NLEM already lists at PHC; never a listing by itself.
- Known gap: the NLEM levothyroxine row did not parse (strength text garbled in the PDF) -> not listed. Missed, never wrong. NHSRC facility-wise EDL is #29.
- Demo stock (#14) now uses this file instead of the interim lookup; demo-path states unchanged.

## NHSRC facility-wise EDL parsed into the free lists (issue #29) — 2026-12-09
- Source: `data/raw/nhsrc_facility_wise_edl.pdf` (46 pp, "Facility-wise EDL based on NLEM 2015", sections Sub Centre, Primary
  Health Centre, Community Health Centre, District Hospital; no SDH section found in the text). PDF creation date 2016-07 (used as
  the source date). The download URL was not recorded when the file was collected, so `url` is null (not guessed).
- Parser: `scripts/data/parse_nhsrc_edl.py` (stdlib + `pdftotext -layout`; not part of `data:build`, re-run by hand) ->
  `data/clean/nhsrc_facility_edl.csv`, 1,257 dosage rows (SC 53, PHC 267, CHC 430, DH 507). The drug name is a merged cell
  centred across its dosage lines, so each dosage line is paired with the nearest name line on the same page; ties
  (`align=ambiguous`, 103) and names more than 4 lines away (`align=far`, 108) stay in the CSV but are never used. Combination
  cells, strength ranges ("300 mg to 500 mg") and qualified strengths ("equivalent to ... elemental iron") are marked, not used.
- `build_free_lists.py` adds it as source `NHSRC_EDL` for that row's level only (never "and above"), exact keys only (no
  molecule_form), sourceRef label with the level and page. Cross-check: the key must also be in NLEM 2022 (any level); 19 rows
  failed it and are in `data/free_lists_unmatched.csv` (atenolol 50/100, ranitidine 150 + syrup, metformin 750, cefixime,
  cholecalciferol 60000 IU, ciprofloxacin 250 inj: medicines/strengths the 2022 list dropped or does not have, so a 2016 list is
  not enough to call them listed today). 134 EDL rows used.
- Coverage of our 883 keys (exact), before -> after: SC 0 -> 10, PHC 75 -> 75, CHC 89 -> 89, DH 89 -> 89, MC 96 -> 96. The EDL
  is a second source on 25 PHC / 48 CHC / 47 DH keys; the new SC listings are amoxicillin 250/500 caps, ciprofloxacin 250/500 tab
  + 0.3% drops/ointment, domperidone 10, folic acid 5, paracetamol 500/650. No govt outlet in `outlets.json` is level SC yet, so
  the SC lists do not show in the demo. Demo-path facts unchanged (Amlopres listed at DH; metformin 500 SR and pantoprazole 40
  tablet not listed).
## CDSCO NSQ / spurious batch lists (issue #42) — 2026-12-09
- The cdsco.gov.in "Latest Alerts" page stops at the June 2025 PDFs. CDSCO's notice "Availability of Not Standard Quality
  (NSQ) Alert on New Link in CDSCO Website" (28 Aug 2025) moved the monthly lists to the official CDSCO online portal:
  https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug (embedded in cdsco.gov.in -> Notifications -> NSQ Alerts). The portal
  serves the same table as JSON (`/CDSCO/filteredNsqDrugTable?month=Oct-2026&source=All&tab=nsq`, and
  `filteredSpuriousDrugTable` for the spurious list). So no PDF parsing was needed for the latest months.
- Months on the portal on 2026-12-09: NSQ Jan–Oct 2026; spurious Jan–May, Jul–Sep 2026. Downloaded the latest three NSQ months
  (Aug, Sep, Oct 2026; State labs + CDSCO labs) and the spurious lists for Aug and Sep 2026 (no Oct spurious list yet) into
  `data/raw/cdsco_nsq/*.json` (raw responses, ~460 KB in total). Re-fetch: `python scripts/data/parse_nsq.py --fetch`.
- `scripts/data/parse_nsq.py` (stdlib) -> `public/data/nsq.json`: **875 real rows** = NSQ Aug 220, Sep 330, Oct 323 (portal
  states 324; one exact duplicate row dropped) + spurious Aug 1, Sep 1. Every portal count matched the rows received.
  0 rows unparsed (`data/nsq_unparsed.csv` is written with a header only). Fields copied as published (whitespace collapsed);
  where the portal gives a brand name it is appended to the product in brackets. The portal mixes UTF-8 with a few
  Windows-1252 bytes (registered sign); only those bytes are decoded as cp1252.
- Plus the **2 D6 demo rows** from `data/demo/nsq_demo.json` (`demo: true`, fictional makers Kesarbagh Formulations /
  Charbagh Healthline Labs; checked: their batch numbers and maker names do not appear in the real rows). `months` and
  `meta.json.nsqMonths` = 2026-08, 2026-09, 2026-10 (real months only; demo rows do not extend coverage).
- Spurious rows name the maker as "Under Investigation" (as published); the strip check never counts that as a maker match.
