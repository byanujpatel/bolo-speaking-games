// Browser voice: text-to-speech for Echo, GD Room and characters, plus an optional speech-to-text fallback
// for players without Kivi (Chrome sends that audio to Google, so it is off by default).
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
export const canSpeak = !!synth;

function voiceFor(lang, hint) {
  const vs = synth?.getVoices() || [];
  const want = lang.toLowerCase();
  return (
    (hint && vs.find((v) => v.name.toLowerCase().includes(hint.toLowerCase()) && v.lang.toLowerCase().startsWith(want.slice(0, 2)))) ||
    vs.find((v) => v.lang.toLowerCase() === want) ||
    vs.find((v) => v.lang.toLowerCase().startsWith(want.slice(0, 2))) ||
    null
  );
}

export function speak(text, { lang = 'en-IN', rate = 1, pitch = 1, hint = null } = {}) {
  return new Promise((resolve) => {
    if (!synth) return resolve(false);
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = rate; u.pitch = pitch;
    const v = voiceFor(lang, hint);
    if (v) u.voice = v;
    const done = () => resolve(true);
    u.onend = done; u.onerror = done;
    setTimeout(done, 1500 + text.length * 120); // never hang
    synth.speak(u);
  });
}
export const stopSpeaking = () => synth?.cancel();
if (synth) synth.getVoices(); // warm the voice list

const Rec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const canRecognize = !!Rec;

// Returns {stop(): Promise<string>, cancel()}. onInterim gets live text.
export function recognize({ lang = 'en-IN', onInterim } = {}) {
  if (!Rec) return null;
  const r = new Rec();
  r.lang = lang; r.continuous = true; r.interimResults = true;
  let finalText = '', interim = '', resolveStop = null, ended = false;
  r.onresult = (e) => {
    interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t + ' '; else interim += t;
    }
    onInterim?.((finalText + interim).trim());
  };
  r.onend = () => { ended = true; resolveStop?.((finalText + interim).trim()); };
  r.onerror = () => {};
  try { r.start(); } catch { return null; }
  return {
    stop() {
      return new Promise((res) => {
        if (ended) return res((finalText + interim).trim());
        resolveStop = res;
        try { r.stop(); } catch { res((finalText + interim).trim()); }
        setTimeout(() => res((finalText + interim).trim()), 2500);
      });
    },
    cancel() { try { r.abort(); } catch {} },
  };
}
