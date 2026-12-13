// KiviInput: one text box that keeps focus. A Kivi paste (or a fast burst of characters) sends itself after 650 ms of quiet.
// Enter sends typed text. Works for any <textarea> or <input>.
const FIELD = 'input:not([type=button]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable="true"], [contenteditable=""]';

export function attachKiviInput(ta, opts = {}) {
  const { onSubmit, onBurst, onChange, quietMs = 650, burstChars = 12, isBlocked = () => false, keepFocus = true, autoSubmit = true } = opts;
  let lastLen = ta.value.length, lastT = 0, burst = 0, timer = null, source = 'typed', burstFired = false, alive = true;

  const submit = () => {
    clearTimeout(timer);
    const text = ta.value.trim();
    const src = source;
    source = 'typed'; burstFired = false; burst = 0;
    if (!text) return;
    if (isBlocked()) { ta.value = ''; lastLen = 0; return; }
    ta.value = '';
    lastLen = 0;
    onSubmit?.({ text, source: src });
  };

  const onInput = (e) => {
    const now = performance.now();
    const delta = ta.value.length - lastLen;
    burst = now - lastT < 60 ? burst + Math.max(delta, 0) : Math.max(delta, 0);
    lastLen = ta.value.length;
    lastT = now;
    const big = (e.data && e.data.length >= burstChars) || delta >= burstChars;
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertReplacementText' || e.inputType === 'insertFromDrop' || burst > burstChars || big) {
      source = 'kivi';
      if (!burstFired) { burstFired = true; onBurst?.(); }
    }
    onChange?.(ta.value, source);
    if (source === 'kivi' && autoSubmit) { clearTimeout(timer); timer = setTimeout(submit, quietMs); }
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && autoSubmit) { e.preventDefault(); submit(); }
  };

  const refocus = () => {
    if (!alive || !keepFocus) return;
    setTimeout(() => {
      if (!alive || !ta.isConnected) return;
      const a = document.activeElement;
      if (a && a !== ta && a.matches?.(FIELD)) return;           // another field is being used
      if (document.querySelector('.scrim')) return;               // a modal is open
      ta.focus({ preventScroll: true });
    }, 0);
  };
  const onVis = () => { if (!document.hidden) refocus(); };

  ta.addEventListener('input', onInput);
  ta.addEventListener('keydown', onKey);
  ta.addEventListener('blur', refocus);
  window.addEventListener('focus', refocus);
  document.addEventListener('visibilitychange', onVis);
  document.addEventListener('click', refocus);
  refocus();

  return {
    focus: refocus,
    submit,
    clear() { ta.value = ''; lastLen = 0; source = 'typed'; burstFired = false; },
    destroy() {
      alive = false;
      clearTimeout(timer);
      ta.removeEventListener('input', onInput);
      ta.removeEventListener('keydown', onKey);
      ta.removeEventListener('blur', refocus);
      window.removeEventListener('focus', refocus);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('click', refocus);
    },
  };
}
