// Push-to-talk on top of the browser's speech APIs. The mic is open only while the button is held.
// Chrome sends the audio to Google's servers to recognise it.

const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;

export const canListen = () => !!Recognition;

const ERRORS = {
  'not-allowed': 'Mic ki permission nahi mili.',
  'service-not-allowed': 'Mic ki permission nahi mili.',
  'audio-capture': 'Mic nahi mila.',
  network: 'Awaaz pehchanne ke liye internet chahiye.',
};

export function createHoldListener({ onInterim, onResult, onError, onState }) {
  if (!Recognition) return null;
  let rec = null;
  let held = false;
  let parts = [];
  let interim = '';
  let failed = false;

  const finish = () => {
    rec = null;
    onState(false);
    const text = [...parts, interim].join(' ').trim();
    parts = [];
    interim = '';
    if (!failed) onResult(text);
  };

  const open = (lang) => {
    rec = new Recognition();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const heard = event.results[i][0].transcript;
        if (event.results[i].isFinal) parts.push(heard);
        else interim += heard;
      }
      onInterim([...parts, interim].join(' '));
    };
    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      failed = true;
      held = false;
      onError(ERRORS[event.error] ?? `Mic error: ${event.error}`);
    };
    // The engine can stop by itself during a pause; keep going while the button is still held.
    rec.onend = () => {
      if (held) {
        if (interim) parts.push(interim);
        interim = '';
        open(lang);
      } else finish();
    };
    rec.start();
  };

  return {
    press(lang) {
      if (rec) return;
      held = true;
      failed = false;
      parts = [];
      interim = '';
      open(lang);
      onState(true);
    },
    release() {
      if (!held) return;
      held = false;
      rec?.stop();
    },
  };
}

let current = null;

export function stopSpeaking() {
  current = null;
  globalThis.speechSynthesis?.cancel();
}

// onDone fires only if this sentence was heard to the end.
export function speak(text, onDone = () => {}) {
  const synth = globalThis.speechSynthesis;
  if (!synth) return onDone();
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text.replace(/(\d),(?=\d)/g, '$1'));
  utterance.lang = 'hi-IN';
  utterance.rate = 1.15;
  utterance.onend = () => {
    if (current === utterance) {
      current = null;
      onDone();
    }
  };
  current = utterance;
  synth.speak(utterance);
}
