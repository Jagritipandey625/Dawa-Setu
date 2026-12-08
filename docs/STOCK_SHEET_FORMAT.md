# Stock sheet format — for a pharmacy, Kendra or hospital counter

Dawa Setu shows patients whether a medicine was recently in stock at your outlet, **with the time you checked it**.
You keep one Google Sheet of your stock, as you may already do. We only **read** it; we never write to it.

## The columns

Row 1 holds the column names. The order does not matter, and extra columns are fine.

| Column | Required | What to write | Example |
|---|---|---|---|
| `medicine_id` | **Yes** | The Dawa Setu id for the medicine, from the list we give you | `p_0074` |
| `checked_at` | **Yes** | When you last checked the shelf, Indian time, `YYYY-MM-DD HH:MM` | `2026-12-09 10:00` |
| `stock_status` | **Yes** | `IN_STOCK`, `LOW`, `OUT` or `UNKNOWN` | `OUT` |
| `outlet_id` | No | Your outlet's Dawa Setu id. Leave it blank, or write your own id — a row naming another outlet is ignored | `govt_osm_way_212503396` |
| `outlet_name`, `product_name_on_pack`, `composition_on_pack`, `dosage_form`, `release_type`, `pack_size`, `pack_unit`, `mrp_on_pack_inr`, `selling_price_inr`, `quantity_units`, `expiry_month_year`, `checked_how`, `checked_by_role`, `notes` | No | For your own records, from our field-kit template (`data/field/pharmacy_stock_template.xlsx`) | `Telmisartan 40 mg tablet` |

**Example rows**

```
medicine_id, checked_at,        outlet_id,              stock_status, product_name_on_pack,     checked_by_role
p_0074,      2026-12-09 10:00,  govt_osm_way_212503396, OUT,          Telmisartan 40 mg tablet, Pharmacist (DDC)
p_0057,      2026-12-09 09:00,  govt_osm_way_212503396, IN_STOCK,     Amlodipine 5 mg tablet,   Pharmacist (DDC)
```

## How each row is used

- `LOW` counts as in stock. `UNKNOWN` rows are skipped — say nothing rather than guess.
- A row with an unknown `medicine_id`, a missing or unreadable time, or a time **in the future** is skipped.
- If several rows name the same medicine (different brands), we show it as in stock if any of them is.
- A check from the last 12 hours shows as **"Available · checked N h ago"**; older checks are shown as less certain,
  and after 72 hours as "Stock not known". **Update the time whenever you check the shelf.**

## What we never read

Write **no** patient names, phone numbers, prescriptions or staff names in the sheet. Use a role such as
"Pharmacist (DDC)". We read only the three required columns and your outlet id.

## Sharing it with Dawa Setu (2 minutes)

1. In the sheet, click **Share** → under *General access*, choose **Anyone with the link** → **Viewer**.
2. Copy the link and send it to the Dawa Setu team. The long id in the link
   (`docs.google.com/spreadsheets/d/<this part>/edit`) is what we add to our configuration.
3. Keep editing the sheet as usual — the app picks up your changes within about a minute.

You can stop at any time by turning link sharing off.

---

*For the team:* each sheet becomes one entry in the `STOCK_SHEETS` Pages variable, e.g.
`{ "govt_osm_way_212503396": "<sheet id>" }` (see `functions/api/_lib/sheets.ts`). Our three demo sheets use
`dataSource: "sample_sheet"` and show a **Demo** tag; only a real outlet's sheet may be `live_sheet`.
Sheet ids are not secret, but keep them out of public chats.
