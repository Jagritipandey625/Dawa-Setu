# Dawa Setu: outlet data-source validation (field sheet)

**Visit 4 places:** 1 government hospital (Lucknow) · 1 Jan Aushadhi Kendra · 2 private pharmacies.
**Goal of these visits:** find out *what system holds their stock* and *whether data can be shared*. Nothing else yet.
**Do not:** promise anything, collect any patient information, take photos of people, or ask for personal phone numbers. Record staff **by role only** (e.g. "store in-charge"), not by name.

> The Hindi lines are a first draft. Please have a Hindi speaker on the team read them once before the visit.

---

## 0. Opening line (say this first, 20 seconds)

**English:** "We are students building a free tool, for a hackathon, that helps patients find where a prescribed medicine is available and cheapest nearby. We are not selling anything. We would like to understand how you keep track of medicine stock, and whether sharing a simple stock list might ever be possible. You can say no to any question."

**Hindi (draft):** "हम छात्र हैं और एक हैकथॉन के लिए मुफ़्त टूल बना रहे हैं, जिससे मरीज़ को पता चले कि दवा पास में कहाँ और सबसे सस्ती कहाँ मिलेगी। हम कुछ बेच नहीं रहे। हम बस यह समझना चाहते हैं कि आप दवाओं का स्टॉक कैसे रखते हैं और क्या कभी एक साधारण स्टॉक सूची साझा करना संभव है। किसी भी सवाल का जवाब देना ज़रूरी नहीं है।"

Ask permission before writing notes: **"May I note your answers?"** (मैं आपके जवाब लिख सकता/सकती हूँ?) Record yes/no in the response sheet.

---

## A. Questions for ALL four outlets

| # | English | Hindi (draft) | Why we ask |
|---|---|---|---|
| A1 | How do you keep track of stock today? (paper register / Excel / Google Sheet / billing software / government portal) | आज आप स्टॉक का हिसाब कैसे रखते हैं? (रजिस्टर / एक्सेल / गूगल शीट / बिलिंग सॉफ़्टवेयर / सरकारी पोर्टल) | decides the integration route |
| A2 | What is the **name** of that software or portal? | उस सॉफ़्टवेयर या पोर्टल का नाम क्या है? | do not assume (e.g. e-Aushadhi / DVDMS / Marg); write it exactly |
| A3 | Can you **export** a stock list (Excel / CSV / PDF)? How long does it take? | क्या आप स्टॉक की सूची निकाल सकते हैं (एक्सेल / सीएसवी / पीडीएफ)? कितना समय लगता है? | simplest data route |
| A4 | How often does stock change? How often is it updated in the system? | स्टॉक कितनी बार बदलता है और सिस्टम में कितनी बार अपडेट होता है? | sets our "how old is this number" labels |
| A5 | Does each medicine have its **composition/salt** recorded, or only the brand name? | क्या हर दवा का **साल्ट/कंपोज़िशन** दर्ज है, या सिर्फ़ ब्रांड नाम? | salt mismatches are our main risk |
| A6 | Is there any system to share data with others (API, link, scheduled email)? Who would decide? | क्या डेटा दूसरों से साझा करने की कोई व्यवस्था है (API, लिंक, ईमेल)? इसका फ़ैसला कौन करेगा? | permission path |
| A7 | What would make you comfortable sharing a stock list (only "in stock / out of stock", delayed by a few hours, only some medicines)? | आप स्टॉक सूची साझा करने में कब सहज होंगे (सिर्फ़ "है / नहीं है", कुछ घंटे देरी से, सिर्फ़ कुछ दवाएँ)? | finds the lowest barrier |
| A8 | Best person and best time to follow up? (**role** only) | आगे बात करने के लिए सही व्यक्ति (पद) और समय क्या है? | follow-up without personal data |

---

## B. Government hospital: extra questions

| # | English | Hindi (draft) |
|---|---|---|
| B1 | Which portal or system does the hospital store use for medicine stock and issue? Who administers it (hospital, district, state)? | अस्पताल का स्टोर दवा के स्टॉक और वितरण के लिए कौन सा पोर्टल/सिस्टम इस्तेमाल करता है? उसे कौन चलाता है (अस्पताल, ज़िला, राज्य)? |
| B2 | Is there a written **essential drug list (EDL)** for this hospital? Can we get a copy (PDF or photo)? Which year? | क्या इस अस्पताल की लिखित **आवश्यक दवा सूची (EDL)** है? क्या उसकी कॉपी मिल सकती है? किस साल की है? |
| B3 | Which medicines are given **free** at the OPD counter, and which must patients buy outside? | OPD काउंटर पर कौन सी दवाएँ **मुफ़्त** मिलती हैं और कौन सी बाहर से लेनी पड़ती हैं? |
| B4 | Is stock visible per **counter** (OPD / emergency / ward) or only for the whole store? | क्या स्टॉक **काउंटर** के हिसाब से दिखता है (OPD / इमरजेंसी / वार्ड) या सिर्फ़ पूरे स्टोर का? |
| B5 | Who must approve sharing even a monthly or weekly stock sheet? (CMS / CMO / director / department) | मासिक या साप्ताहिक स्टॉक शीट साझा करने की मंज़ूरी कौन देता है? (CMS / CMO / निदेशक / विभाग) |
| B6 | Can you tell us the opening hours of the pharmacy counter? | दवा काउंटर का समय क्या है? |

*Important:* hospital pharmacy lists are **"listed", not "available"**. Never write "free" unless they say that medicine is currently free.

---

## C. Jan Aushadhi Kendra: extra questions

| # | English | Hindi (draft) |
|---|---|---|
| C1 | Which billing/stock software does the Kendra use? Is it provided by PMBI? | केंद्र कौन सा बिलिंग/स्टॉक सॉफ़्टवेयर इस्तेमाल करता है? क्या वह PMBI से मिला है? |
| C2 | How do you order stock from PMBI / the distributor? How long does a delivery take? | आप PMBI / डिस्ट्रीब्यूटर से स्टॉक कैसे मँगवाते हैं? डिलीवरी में कितना समय लगता है? |
| C3 | Which medicines are **often out of stock**? Which are always available? | कौन सी दवाएँ **अक्सर ख़त्म** रहती हैं और कौन सी हमेशा मिलती हैं? |
| C4 | Would you be willing to tap a simple "in stock / out of stock" for 10 to 20 medicines on a phone or sheet? How often? | क्या आप 10-20 दवाओं के लिए फ़ोन या शीट पर "है / नहीं है" भर सकते हैं? कितनी बार? |
| C5 | Opening hours (and holidays)? | खुलने का समय (और छुट्टियाँ)? |
| C6 | Check our data: is this MRP on your shelf correct? (show 3 products from `ja_mrp.csv`) | क्या आपकी शेल्फ़ पर यह MRP सही है? (हमारी सूची से 3 दवाएँ दिखाएँ) |

---

## D. Private pharmacy (×2): extra questions

| # | English | Hindi (draft) |
|---|---|---|
| D1 | Which billing software (Marg, GoFrugal, Busy, other, none)? Does it have an export or report option? | कौन सा बिलिंग सॉफ़्टवेयर (Marg, GoFrugal, Busy, अन्य, कोई नहीं)? क्या उसमें एक्सपोर्ट/रिपोर्ट का विकल्प है? |
| D2 | Would you share a stock list in Google Sheets or Excel for some medicines? Weekly? Daily? | क्या आप कुछ दवाओं की स्टॉक सूची गूगल शीट या एक्सेल में साझा करेंगे? साप्ताहिक? रोज़? |
| D3 | Do you also keep generic or Jan Aushadhi-equivalent medicines? Which ones are asked for most? | क्या आप जेनेरिक या जन औषधि जैसी दवाएँ भी रखते हैं? सबसे ज़्यादा कौन सी माँगी जाती हैं? |
| D4 | Would you be okay with being listed publicly as a pharmacy on a map (name, address, hours)? | क्या आप नक्शे पर फ़ार्मेसी के रूप में (नाम, पता, समय) दिखाए जाने से सहमत हैं? |
| D5 | What would you want in return (more customers, nothing, reports)? | बदले में आप क्या चाहेंगे (ज़्यादा ग्राहक, कुछ नहीं, रिपोर्ट)? |
| D6 | Opening hours, and is the shop open 24 hours or on Sundays? | खुलने का समय; क्या 24 घंटे या रविवार को खुली रहती है? |

---

## E. Capture sheet (one row per visit)

Fill `outlet_validation_responses.csv` (same folder), one row per outlet. Use short factual answers. Leave a cell **blank** if not asked or refused; write `REFUSED` if they declined. Use roles, not names.

## F. Ground rules after the visits
- Share nothing the outlet did not agree to share. No promises of integration or payment.
- A verbal "yes, maybe" is **not** permission. Write down exactly what they said, then ask for the approval path (B5/A6).
- Anything they tell you about stock is a **claim with a date**, not verified data. Record the date and who said it (role).
