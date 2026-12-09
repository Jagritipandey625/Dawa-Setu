# Video script (#31): narration and shots

The submitted video is `Dawa_Setu_demo.mp4` (4:32, 1080p, 30 fps). It is rebuilt from the live app by
`tmp/video/` scripts (not committed): headless Chrome screenshots at 390 px, slides exported from the
official template, Windows text-to-speech narration, ffmpeg. Captions: `Dawa_Setu_demo.srt`.
To re-record with a human voice, read the lines below over the same shots, in this order.

| # | On screen | Narration |
|---|---|---|
| 1 | Slide 1 | This is Dawa Setu, which means medicine bridge. It is built for patients at Uttar Pradesh government hospitals, for the Affordable Medicine Discovery use case. |
| 2 | Slide 2 | UP already pays for free medicine. But the CAG found that 60% of outpatients surveyed at two medical colleges did not get all their prescribed medicines, and in Lucknow's six PHCs, seven to ten of twenty sampled drugs were never available. When the counter runs out, the patient pays the brand price at a private shop, and what the counter could not give is not recorded anywhere. |
| 3 | Hindi first, no login | The app opens in Hindi, with English one tap away. The patient is at Balrampur Hospital, a District Hospital. There is no login and no name. |
| 4 | Photo of the prescription | They take a photo of the prescription. Here we use our own sample prescription, never a real patient's. Gemini reads the photo on our server; the key never reaches the phone. |
| 5 | Human gate 1: the patient taps | All five lines are read. For each one, the app shows the three closest names with their exact composition. Nothing is pre-selected: the patient taps the medicine on their prescription. That is the first human gate. |
| 6 | Free → Jan Aushadhi → private | The plan follows a fixed order: government free first, then Jan Aushadhi, and a private shop only last. Glycomet 500 SR is not on the free list, because the national list has the plain tablet, not the sustained-release one. So the app shows only SR alternatives with the same composition. |
| 7 | Listed as free → counter slip | Amlopres 5 is listed as free at District Hospital level. Instead of the brand, the patient gets a counter slip: amlodipine, 5 mg, tablet, to ask for at the free counter. |
| 8 | A timestamp, not a guess | Every stock badge shows how old it is and where it came from. Tap How do we know, and the app explains it. Available needs a check from the counter or a store sheet within twelve hours. Demo stock is labelled Demo. |
| 9 | Hard stop | Thyronorm contains levothyroxine, which is on our do-not-substitute list. The app shows a hard stop and offers no alternative at all. |
| 10 | At the counter | At the counter, the patient shows this screen and taps Got it or Not given for each medicine. Here, Telma and Glycomet were not given. |
| 11 | Re-plan only what is missing | The app re-plans only what is missing. Both medicines are at the Jan Aushadhi Kendra on this same campus, with official prices. One stop, same trip. If a free-list medicine was not given, it also shows the 104 health helpline. |
| 12 | Trip summary | The trip summary: three at the free counter, two at Jan Aushadhi. Each Not given was shared anonymously, with just five fields. |
| 13 | Department shortage radar | Those signals feed the department's shortage radar, live across phones, by composition and facility. Today the department sees indents, not what the counter could not give. The history is demo data. |
| 14 | Strip check | The app can also check a medicine strip. Gemini reads the batch number, and the app looks it up in 875 real CDSCO Not of Standard Quality entries. This sample uses a fictional maker. A match says pause and ask the pharmacist. It never says safe or fake. |
| 15 | Demo counter mode | Pharmacists have a demo counter mode with a PIN: one tap per medicine marks it in or out, and patients see it after a refresh. |
| 16 | What the AI does — and never does | The About screen says plainly what the AI does, what it never does, and where every piece of data comes from. |
| 17 | Slide 4 | Under the hood: a Hindi-first web app that works offline. The data and the rules engine run on the phone, with 282 automated tests. Four small Cloudflare functions hold the secrets: Gemini for photos, Google Sheets for outlet stock, and KV for taps and signals. |
| 18 | Slide 6 | Our rule is simple: AI reads, rules decide, people confirm. A swap needs an exact composition match, including salt, strength, form and release. The patient and the pharmacist stay in charge, and there is no dosage advice. |
| 19 | Slide 5 | It is cheap to scale: no logins, no database, and about one megabyte of data per phone. The path to production is a one-district pilot, a pharmacist review of every composition, and later a read-only DVDMS stock feed. |
| 20 | Slide 7 | We are honest about the limits. Medicine data is not yet pharmacist-verified, the free lists are national because UP's own list is not public, and stock is demo data until an outlet shares its sheet. |
| 21 | Slide 1 | Dawa Setu. Free government medicine first, one trip, and a timestamp, not a guess. Thank you. |
