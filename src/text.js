// Speech engines return Hindi in two scripts: Devanagari (hi-IN) or roman (en-IN, typing).
// Everything below turns both into one roman form, so the parser has only one language to read.

const CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h', ळ: 'l',
};
const WITH_NUKTA = { क: 'q', ज: 'z', फ: 'f', ड: 'r', ढ: 'rh', ख: 'kh', ग: 'g' };
const VOWELS = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri', ऑ: 'o' };
const MATRAS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o', 'ॅ': 'e' };

const VIRAMA = '्';
const NUKTA = '़';
const ANUSVARA = 'ं';
const CHANDRABINDU = 'ँ';
const VISARGA = 'ः';
const LABIALS = 'पफबभम';

function transliterateWord(word) {
  const chars = [...word.normalize('NFD')];
  const syllables = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const last = syllables[syllables.length - 1];
    if (CONSONANTS[ch]) {
      let c = CONSONANTS[ch];
      if (chars[i + 1] === NUKTA) {
        c = WITH_NUKTA[ch] ?? c;
        i++;
      }
      // Every consonant carries a hidden "a" until a matra or virama replaces it.
      syllables.push({ c, v: 'a', inherent: true, tail: '' });
    } else if (VOWELS[ch]) {
      syllables.push({ c: '', v: VOWELS[ch], inherent: false, tail: '' });
    } else if (MATRAS[ch] && last) {
      last.v = MATRAS[ch];
      last.inherent = false;
    } else if (ch === VIRAMA && last) {
      last.v = '';
      last.inherent = false;
    } else if ((ch === ANUSVARA || ch === CHANDRABINDU) && last) {
      last.tail = chars[i + 1] && LABIALS.includes(chars[i + 1]) ? 'm' : 'n';
    } else if (ch === VISARGA && last) {
      last.tail = 'h';
    }
  }

  // Schwa deletion: Hindi writes "रमेश" as ra-me-sha but says "ramesh".
  const n = syllables.length;
  if (n > 1 && syllables[n - 1].inherent && !syllables[n - 1].tail) syllables[n - 1].v = '';
  for (let i = n - 2; i >= 1; i--) {
    const cur = syllables[i];
    const prev = syllables[i - 1];
    const next = syllables[i + 1];
    if (cur.inherent && !cur.tail && prev.v !== '' && next.c && next.v !== '' && !next.inherent) {
      cur.v = '';
    }
  }

  const out = syllables.map((s) => s.c + s.v + s.tail).join('');
  return out.length > 2 ? out.replace(/aa$/, 'a') : out;
}

export function romanize(text) {
  return String(text)
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[।॥]/g, '.')
    .replace(/[ऀ-ॣ॰-ॿ]+/g, transliterateWord);
}

// "udhaar" / "udhar", "bees" / "bis": one spelling for matching.
export function fold(word) {
  return String(word)
    .toLowerCase()
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/w/g, 'v');
}

// Returns [{ raw, key }]. A "|" token marks a pause (comma or full stop).
export function tokenize(text) {
  const clean = romanize(text)
    .toLowerCase()
    // Recognisers write "saade teen" as a clock time. "3:30 sau" is clear; a bare "3:30" could be
    // 3.5 or 350, so it is dropped and the app asks for the rate.
    .replace(/\b(\d{1,2}):30\s*(?:sau|sou|so)\b/g, ' sade $1 sau ')
    .replace(/\b(\d{1,2}):30(?=\s*(?:hazar|hazaar|hajar|thousand))/g, ' sade $1 ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/₹/g, ' rupaye ')
    .replace(/\brs\.?(?=[\s\d]|$)/g, ' rupaye ')
    .replace(/\/-/g, ' ')
    .replace(/(\d)(?!k\b)([a-z])/g, '$1 $2')
    .replace(/\.(?!\d)|(?<!\d)\.|[,;!?]/g, ' | ')
    .replace(/[^a-z0-9.|\s]/g, ' ');
  return clean
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, key: raw === '|' ? '|' : fold(raw) }));
}
