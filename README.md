# NilamiBol

**A voice-first auction book for vegetable mandis.** The commission agent's clerk holds one button, says the lot
in Hindi or Hinglish, hears it read back, and the farmer can listen to the slip.

> "Ramprasad, tamatar, barah crate, saade teen sau, Salim ko"
> → *Ramprasad, tamatar, 12 crate, 350 rupaye, Salim. Total 4,200.*

## The problem

Produce is sold lot after lot by open shouting. The clerk has seconds to note farmer, crop, quantity, rate and
buyer before the next lot. A missed or misread number becomes a dispute at payment time. The clerk's eyes and
hands are busy, so typing does not fit; one spoken sentence does.

## Run

```bash
docker compose up
```

Open **http://localhost:3000** in Chrome and allow the microphone. No keys, no accounts, no `.env` needed.

Without Docker (Node 20+): `npm start`. Tests: `npm test` (no install step; there are no dependencies).

## Try it

1. Press **Demo din bhariye** for a sample morning.
2. Hold **Bolo**, say a lot, release. (Or type it in the box.)

| Say | Result |
|---|---|
| `Ramprasad, tamatar, barah crate, saade teen sau, Salim ko` | Five fields, total 4,200 |
| `rate chaar sau` | Only the rate changes, total 4,800 |
| `Mohan, pyaz, pandrah bori, Raju ko` | Asks only: "Rate kya laga?" |
| `Mohan, pyaz, pandrah bori, dhai sau nahi teen sau, Raju ko` | Uses 300 |
| `Shivkumar, tamatar, das crate, teen sau, Salim ko` | Asks: "Yadav ya Verma?" |
| `Ramprasad, tamatar, barah crate, 3500, Salim ko` (after demo day) | Asks: "Rate 3,500 hai ya 350?" |
| `haan` / `galat` | Confirm or cancel |
| `Salim se kitna lena hai` | Spoken total |
| `aaj tamatar ka bhav kya raha` | Today's lowest and highest rate |

## Rules the app follows

- It never guesses a number or a name. Unclear input becomes a question.
- Only confirmed ("Pakka") lots are counted.
- Starting the next lot confirms the previous one only if its read-back was heard to the end; otherwise it is
  marked "Check karo".
- Cancelled lots stay visible.

## Dependencies, risks and limits

- Speech recognition and synthesis come from the browser. Chrome sends audio to Google and needs internet. If voice
  is unavailable, the typed box uses the same parser.
- Chrome often hears mandi words differently ("crate" as "carat", "saade teen sau" as "3:30 sau"). Known
  forms are handled and tested in `tests/heard.test.js`; "Hinglish (India)" is the default because it did better
  than "Hindi" with generated test speech. Real voices in a noisy yard have not been measured.
- The parser is rule based: it handles the mandi sentence and common variations, not free conversation.
- Not yet tested in a real mandi, so accuracy in noise is unknown.
- Data stays in one browser. No sync, commission or deductions.

## Code

See [docs/CODE_WALKTHROUGH.md](docs/CODE_WALKTHROUGH.md).

Built with Claude Code during the Scaler x Wispr Flow "India Runs on Voice" hackathon, November 2026.
