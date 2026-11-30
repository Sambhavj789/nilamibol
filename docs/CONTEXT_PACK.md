---
title: Context pack (chat AI ko pehle ye paste karo)
status: active
updated: 2026-11-30
---

# NilamiBol: context pack

> **Kaise use karein:** ye poori file kisi bhi chat AI (ChatGPT, Gemini, Claude.ai, DeepSeek) ya
> agy / opencode ko sabse pehle paste karo. Uske baad apna task likho, aur jin files ko badalna hai
> unka poora code bhi paste karo. HQ Navigator (`tools/hq-navigator`) ye bundle khud bana deta hai.
> Size limit: ye file 250 lines se kam rehni chahiye.

## 1. Ye kya hai (2-3 lines)

Sabzi mandi ke liye voice-first auction book. Commission agent ka clerk button daba ke boli bolta hai ("Ramprasad, tamatar, barah crate, saade teen sau, Salim ko"),
app 5 fields nikalta hai (kisan, fasal, maal, rate, kharidar), read-back bolta hai, kisan slip sun sakta hai. Browser web app, zero dependency,
Hindi/Hinglish. Scaler x Wispr hackathon prototype (submit 30 Nov 2026).

## 2. Tech stack

| Part | Tech + version | Folder |
|---|---|---|
| Frontend | Plain HTML + CSS + vanilla JS ES modules (no framework, no build step) | `index.html`, `styles.css`, `src/` |
| Voice | Browser Web Speech API (recognition + synthesis), push-to-talk | `src/voice.js` |
| Logic | Rule-based Hinglish parser + dialog state machine (no LLM, no keys) | `src/parser.js`, `dialog.js`, `lots.js`, `numbers.js`, `names.js`, `text.js` |
| Server | Tiny static file server (`node server.mjs`), Node >= 20 | `server.mjs` |
| Storage | localStorage in one browser (no sync) | `src/store.js` |
| Tests | `node --test` (zero install) | `tests/acceptance.test.js` |
| Run | `npm start` ya `docker compose up` -> http://localhost:3000 (Chrome) | `Dockerfile`, `docker-compose.yml` |

## 3. Architecture (bada picture)

```mermaid
flowchart LR
  clerk["Clerk<br/>Bolo button"] --> voice["voice.js<br/>listen and speak"]
  voice --> app["app.js<br/>screen only"]
  app --> dialog["dialog.js<br/>handle()"]
  dialog --> parser["parser.js<br/>numbers.js, text.js"]
  dialog --> names["names.js"]
  dialog --> lots["lots.js<br/>pure state"]
  app --> store[("store.js<br/>localStorage")]
```

Boundaries: koi guard.json nahi hai, par convention: `dialog.js` hi UI aur tests ka darwaza hai (`handle()`). `app.js` sirf screen/DOM; logic wahan nahi.
`lots.js`, `parser.js`, `numbers.js`, `names.js`, `text.js` pure functions hain (no DOM, no I/O).

## 4. Folder map (sirf zaroori)

```text
nilamibol/
  index.html, styles.css   ek page UI
  server.mjs               static server, PORT/HOST env (defaults 3000, 127.0.0.1)
  src/text.js              Devanagari -> roman (schwa deletion)
  src/numbers.js           "saade teen sau" -> 350 (state machine); "teen sau chaar sau" = do rate
  src/parser.js            classify (lot/sawaal/sudhaar/haan-galat), parseLot, afterCorrection
  src/names.js             kisan/kharidar naam match: poora, aansik (poochho), sujhav (kabhi auto nahi)
  src/lots.js              pure state: khata, total, status (adhoora suna pakka check radd), integer paise
  src/dialog.js            sabse important: missing(), settle, closePrevious, handle()
  src/voice.js             push-to-talk, speak onDone sirf poora sunne par
  src/app.js               screen: DOM, textContent only
  src/demo.js, store.js    demo din, localStorage
  tests/acceptance.test.js clerk() helper + end-to-end boli ke test
  docs/CODE_WALKTHROUGH.md file-by-file Hinglish walkthrough
```

## 5. Main flow (ek lot)

```mermaid
sequenceDiagram
  participant C as Clerk
  participant V as voice.js
  participant A as app.js
  participant D as dialog.js
  participant P as parser.js
  participant L as lots.js
  C->>V: hold Bolo, speak
  V->>A: transcript
  A->>D: handle with state, session, text, now
  D->>P: classify and parseLot
  D->>L: save lot, status
  D-->>A: state, session, reply
  A-->>C: screen plus spoken read-back
```

## 6. Kabhi mat todna (hard rules)

- **Kabhi andaaza nahi:** koi number ya naam guess nahi hota. Unclear input = sawaal poochna ("Rate kya laga?", "Yadav ya Verma?"). Naam me sirf sujhav, auto-accept kabhi nahi.
- Sirf confirmed ("pakka") lots count hote hain. `pakka` tabhi jab `isComplete`. Agla lot pichhle ko tabhi confirm karta hai jab uska read-back poora suna gaya, warna `check`.
- Radd (cancelled) lots screen par dikhte rehte hain, delete nahi hote.
- Paisa **integer paise** me; rupees sirf display par. Floats nahi.
- `lots.js` pure: purana state mutate nahi, naya lautao.
- Unusual rate (e.g. 3500 vs 350) par confirm poochho; limits `MAX_RATE`/`MAX_QTY` mis-hearing se bachate hain.
- XSS: user text `textContent` se lagao, `innerHTML` se kabhi nahi.
- Koi API key / login / backend DB nahi; data ek browser me rehta hai. Koi secret (`.env`) mat jodo ya padho; `.env.example` me sirf PORT/HOST.
- **Owner-only:** parser/dialog ka core behaviour, hackathon submission material (deck/video script `..\saas\nilamibol-submission`), repo public hai (push, GitHub Pages, submit = founder). Asli mandi/farmer data ya real names/phones code ya prompt me mat daalo.
- Koi naya package/dependency mat jodo (founder ki permission ke bina). Project zero-dependency hai (`npm install` ki zarurat nahi).
- Ek code file 500 lines se badi nahi honi chahiye (is project me guard nahi hai, par rule wahi hai; abhi sabse badi file 256 line).
- Sab 23 tests green rahne chahiye; test kamzor mat karo.

## 7. Code ka style

- Vanilla JS ES modules, `import ... from './x.js'` (extension ke saath), named exports, single quotes, semicolons, 2-space indent.
- Chhote pure functions pehle; side effects (voice, DOM, localStorage) sirf `voice.js`, `app.js`, `store.js` me.
- Dialog result hamesha `{ state, session, reply }`. Missing field ka reply `missing()` se, ek-ek sawaal, fixed order (kisan, fasal, maal, unit, rate, kharidar).
- Fasal/unit fixed list (`CROPS`, `UNITS` in `parser.js`). Jo parse na ho wo `null`.
- User-facing text Hinglish roman me; code comments English me.
- Tests: `tests/*.test.js`, `node:test` + `node:assert/strict`, `clerk()` helper se boli simulate karo (fixed `NOW`, deterministic).

## 8. Recipes: common kaam

| Kaam | Kaunsi files | Steps |
|---|---|---|
| Nayi fasal ya unit | `src/parser.js` (`CROPS`/`UNITS`), `tests/acceptance.test.js` | 1. List me spelling + variants jodo. 2. `parseLot` ka test. 3. `npm test`. |
| Nayi boli ka vakya / sawaal (jaise "X ka total") | `src/parser.js` (`classify`), `src/dialog.js` (`handle`), test | 1. `classify` me naya kind. 2. `handle` me branch, reply Hinglish me. 3. Acceptance test `clerk().say(...)`. |
| Naya number bolne ka tareeka | `src/numbers.js`, test | State machine me token jodo; "teen sau chaar sau" = do rate wala rule na tootey. |
| Naya naam-match rule | `src/names.js`, test | Auto-accept sirf pakke match par; baaki sawaal ya sujhav. |
| Screen / button badlav | `index.html`, `styles.css`, `src/app.js` | Sirf DOM; logic `dialog.js` me; `textContent` use karo. |
| Naya field lot me | `src/lots.js`, `dialog.js` (`missing`, `readback`), `parser.js`, tests | `isComplete` + `readback` + `missing` teeno update karo; paise integer. |

## 9. Check (har badlav ke baad)

```powershell
npm test
```

Is project me `scripts/guard.cjs` nahi hai; `npm test` hi poora gate hai. Voice real mic ke bina headless test nahi hoti: typed box wahi parser use karta hai.

## 10. Abhi ki state

Live state yahan hai: `docs/status.md` (copy mat karo, wahi padho). Code walkthrough: `docs/CODE_WALKTHROUGH.md`. Pending founder calls (mic test, demo video, submit): status.md me.
Note: is repo me `AGENTS.md`, `docs/00-index.md`, `docs/START_HERE.md` nahi hain; ye pack hi agents ki entry point hai.

## 11. AI, jawab is format me do (zaroori)

````text
1. Pehle 3-5 lines: kya badloge aur kyun.
2. Har badli hui file POORI likho (sirf snippet nahi), is header ke saath:
   ### FILE: relative/path/from/project/root.ext
   ```<language>
   ...poora file content...
   ```
3. File delete karni ho to:  ### DELETE: relative/path
4. Naya package, naya folder structure ya rules (section 6) todna pade to code mat likho, pehle pucho.
5. Jo tests badle ya jode, unhe bhi FILE format me do. Aakhir me batao kaunsa check command chalana hai.
````
