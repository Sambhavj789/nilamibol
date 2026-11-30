# Code walkthrough (Hinglish)

Isi order me padho. Neeche wali file upar wali pe tiki hai.

## Ek lot ka safar

```
Bolo dabaya → voice.js (sunna) → app.js send() → dialog.js handle()
                                                   ├─ parser.js  (vakya → fields)
                                                   │    ├─ text.js     (Devanagari → roman)
                                                   │    └─ numbers.js  ("saade teen sau" → 350)
                                                   ├─ names.js   (naam list se milana)
                                                   └─ lots.js    (khata, total)
           ← screen + bolke jawab ← { state, session, reply }
```

## Files

### `src/text.js`
Hindi speech Devanagari me aata hai. Yahan wo roman banta hai, taaki parser ko ek hi lipi padhni pade.
**Schwa deletion:** "रमेश" likhne me ra-me-sha, bolne me "ramesh".

### `src/numbers.js`
Chhota state machine: "saade teen sau" = (3 + 0.5) × 100. Do khaas niyam:
- "teen sau chaar sau" **do** rate hain, 30,400 nahi.
- "three fifty" = 350.

### `src/parser.js`
- `classify`: ye lot hai, sawaal hai, sudhaar hai, ya haan/galat?
- `parseLot`: fasal aur unit fixed list se; maal = unit se pehle wala number; rate = bacha hua number;
  kharidar = "ko" se pehle; kisan = pehla bacha naam.
- `afterCorrection`: "dhai sau **nahi** teen sau" me baad wala jeetta hai.
- Jo na mile wo `null`. Andaaza kabhi nahi.

### `src/names.js`
Pehle poora match, phir aansik ("Shivkumar" → do log → poochho), phir Hindi spelling wala dheela match,
aur ek akshar ke farak pe sirf **sujhav**, apne aap kabhi nahi.

### `src/lots.js`
Pure functions: purana state badalte nahi, naya lautate hain. Paisa **integer paise** me.
Status: `adhoora`, `suna`, `pakka`, `check`, `radd`. `pakka` tabhi jab `isComplete` ho.

### `src/dialog.js` (sabse important)
- `missing`: lot me pehli kami kya hai? Wahi sawaal.
- `settle`: save karo, phir sawaal ya read-back.
- `closePrevious`: nayi boli aayi toh pichla `pakka` (agar read-back poora suna) warna `check`.
- `handle`: darwaza. UI aur tests dono yahin se aate hain.

### `src/voice.js`
Push-to-talk. Button dabe rehne tak engine band ho jaaye toh dobara chalu. Bolte waqt mic band.
`speak` ka `onDone` sirf tab chalta hai jab poora vakya suna gaya.

### `src/app.js`
Sirf screen. User ka text `textContent` se lagta hai, `innerHTML` se kabhi nahi (XSS se bachav).

## Judge poochein toh

| Sawaal | Jawab |
|---|---|
| Shor me kya hoga? | Sirf button dabe rehne pe sunta hai, fixed list, ajeeb rate pe check, read-back. Mandi me ek baar try kiya, chala; shor me accuracy abhi naapi nahi |
| Galat number save ho gaya? | "rate chaar sau" se sudhaar, "galat" se radd; radd lot dikhta rehta hai |
| LLM kyun nahi? | Turant, free, bina key, aur har faisla samjhaya ja sakta hai. Paise me andaaza nahi chahiye |
| Agle lot ka button confirm kyun? | Boli me har baar "haan" ka time nahi. Read-back poora na suna ho toh "Check karo" |
| Aage kya? | Arhtiya ke saath pilot, offline recognition, sync, commission hisaab |
