# Live demo script (#47): about 4 minutes, two phones

For the jury session (2:30–4 PM, 9 Dec). Phone A = patient, phone B = pharmacist (counter mode) and radar.
URL: https://dawa-setu.pages.dev. Everything shown is real public data except stock, outlet sheets, radar
history, the two fictional NSQ entries and the sample prescription and strips. The app labels those "Demo".

## 10 minutes before

1. Both phones: open the URL once on Wi-Fi so the app and data are cached; "Add to Home screen" on phone A.
2. Phone B: open `#counter`, enter the demo PIN (ask Manoj; it is not written anywhere), pick Balrampur Hospital,
   tap **In stock** for Amlopres 5. Do this **after** any patient taps, so the badge reads "Available · from the
   counter" (a newer patient "Got it" tap lowers it to "Possibly available"; see TEST_REPORT L2).
3. Phone A: language Hindi (default). Close other apps; brightness up.
4. Have the printed sample strips A and B and the sample prescription ready (made by us, fictional doctor/maker).

## The run

| Time | Phone | Do | Say |
|---|---|---|---|
| 0:00 | A | Home in Hindi; tap English once | "Hindi first, no login. The patient is at Balrampur Hospital, a District Hospital." |
| 0:15 | A | **Take a photo of the prescription** → photo of the printed sample (or **Use the sample prescription photo**) | "Gemini reads it on our server. The key never reaches the phone." |
| 0:30 | A | Tap the right name in each top-3 list | "Nothing is pre-selected. The patient taps: human gate one." |
| 0:50 | A | **See my plan**; show Glycomet 500 SR | "Not on the free list: the national list has the plain tablet. Only SR alternatives are shown." |
| 1:10 | A | Scroll to Amlopres 5 → **How do we know?** | "Listed as free at DH level. Ask for this generic. The badge shows its age and source." |
| 1:30 | A | Scroll to Thyronorm | "Levothyroxine: hard stop, no alternatives." |
| 1:40 | A | **Show at the counter** → Got it / **Not given** for Telma 40 and Glycomet → **Next step** | "Only what is missing is re-planned: one stop at the Jan Aushadhi Kendra on this campus." |
| 2:10 | A | **Got it here** ×2 → **Done** | "Each Not given was shared anonymously: five fields, no name." |
| 2:20 | B | Open `#radar`, **Refresh** | "The department sees what the counter could not give, live, by composition." Telma 40 at Balrampur goes up by one within a minute. |
| 2:45 | B | `#counter` → tap **Out** for Telma 40 at Balrampur | |
| 2:55 | A | Back to the plan → **Refresh stock** | Expect **"Mixed reports — ask first"** (not "Reported out") because older demo reports said in stock (TEST_REPORT L1). Say: "The counter's tap reaches the patient's phone." |
| 3:10 | A | Home → **Check a medicine strip** → photo of strip A (or **Sample strip A**) → **Check** | "Batch looked up in 875 real CDSCO NSQ entries. This one is a fictional maker: pause and ask the pharmacist." |
| 3:30 | A | Strip B → **Check** | "No match says: not on the lists we checked. This is not a guarantee." |
| 3:45 | A | Airplane mode on → New prescription → type "Telma" → plan | "It still works offline. Only photo reading needs the network." |
| 4:00 | A | `#about` | "What the AI does, and never does." |

## After the demo

- Phone B: `#counter` → **In stock** for Telma 40 at Balrampur, so the next viewer does not see your "Out" tap.

## If something fails

- Photo slow (> 8 s): the app offers typing; tap **Type the names instead**, or on the confirm screen use
  **Demo: Add a medicine** to load the same five medicines.
- No network at the venue: skip the radar and counter steps; everything else works offline.
- "Possibly available" instead of "Available": a newer patient tap was recorded; re-do step 2 of the checklist.
