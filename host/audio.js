export function setupAudio(root) {
  const sound = document.getElementById('sound'),
    AudioEngine = window.AudioContext || window.webkitAudioContext;
  const pans = { lampOn: 0.65, lampOff: 0.65, card: -0.34, click: 0.32, keyDown: 0, keyUp: 0 };
  let audio,
    enabled = true,
    lastKeySound = -Infinity;
  try {
    enabled = localStorage.getItem('zi-sound-v2') !== 'off';
  } catch {}
  sound.hidden = !AudioEngine;
  sound.setAttribute('aria-pressed', String(enabled));
  // Generate each short, damped impact once. No audio requests, and no playback before a gesture.
  const samples = new Map();
  const timbres = {
    keyDown: { duration: 0.058, hz: 185, volume: 0.16 },
    keyUp: { duration: 0.044, hz: 250, volume: 0.1 },
    click: { duration: 0.036, hz: 1360, volume: 0.045 },
    lampOn: { duration: 0.075, hz: 390, volume: 0.11 },
    lampOff: { duration: 0.075, hz: 330, volume: 0.1 },
    card: { duration: 0.235, hz: 175, volume: 0.057 }
  };
  function play(kind) {
    const now = performance.now();
    if (!enabled || !AudioEngine || document.hidden) return;
    const keyboard = kind === 'keyDown' || kind === 'keyUp';
    if (keyboard && now - lastKeySound < 18) return;
    try {
      unlockAudio();
      if (!audio) return;
      if (!samples.has(kind)) {
        const { duration, hz, volume } = timbres[kind],
          rate = audio.sampleRate;
        const buffer = audio.createBuffer(1, Math.ceil(rate * duration), rate),
          data = buffer.getChannelData(0);
        let noise = 0;
        for (let i = 0; i < data.length; i++) {
          const t = i / rate,
            u = t / duration;
          const white = Math.random() * 2 - 1;
          const color = kind === 'card' ? 0.16 : keyboard ? 0.13 : 0.38;
          noise += (white - noise) * color;
          if (kind === 'card') data[i] = volume * noise * Math.sin(Math.PI * u) ** 2;
          else if (keyboard) {
            // Filtered noise supplies the short plastic click, with a quiet
            // low body on press and a lighter spring return on release.
            const high = white - noise;
            const decay = kind === 'keyDown' ? 76 : 125;
            const click = high * Math.exp(-t * (kind === 'keyDown' ? 205 : 255));
            const body = noise * Math.exp(-t * decay);
            const resonance =
              Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * (kind === 'keyDown' ? 74 : 132));
            data[i] = volume * (click * 0.48 + body * 0.29 + resonance * 0.07);
          } else if (kind === 'lampOn' || kind === 'lampOff') {
            const snap = (white - noise) * Math.exp(-t * 190);
            const body = noise * Math.exp(-t * 62);
            const resonance = Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 112);
            data[i] = volume * (snap * 0.55 + body * 0.32 + resonance * 0.09);
          } else {
            const age = t;
            const env = Math.min(1, age * 1200) * Math.exp((-age * 7) / duration);
            data[i] = volume * env * (noise + 0.42 * Math.sin(2 * Math.PI * hz * age));
          }
        }
        samples.set(kind, buffer);
      }
      const src = audio.createBufferSource();
      src.buffer = samples.get(kind);
      src.playbackRate.value = 0.96 + 0.08 * Math.random();
      const pan = pans[kind] || 0;
      if (audio.createStereoPanner && pan) {
        const panner = audio.createStereoPanner();
        panner.pan.value = pan;
        src.connect(panner).connect(audio.destination);
      } else src.connect(audio.destination);
      src.start();
      if (keyboard) lastKeySound = now;
    } catch {}
  }
  const unlock = new AbortController();
  let resuming = false;
  function unlockAudio() {
    if (!enabled || !AudioEngine || document.hidden) return;
    try {
      audio ??= new AudioEngine();
      if (audio.state === 'running') unlock.abort();
      else if (!resuming) {
        resuming = true;
        audio
          .resume()
          .then(() => {
            if (audio.state === 'running') unlock.abort();
          })
          .catch(() => {})
          .finally(() => {
            resuming = false;
          });
      }
    } catch {}
  }
  addEventListener('pointerdown', unlockAudio, {
    capture: true,
    passive: true,
    signal: unlock.signal
  });
  addEventListener('keydown', unlockAudio, { capture: true, signal: unlock.signal });
  sound.addEventListener('click', () => {
    enabled = !enabled;
    sound.setAttribute('aria-pressed', String(enabled));
    try {
      localStorage.setItem('zi-sound-v2', enabled ? 'on' : 'off');
    } catch {}
    if (enabled) play('click');
  });
  addEventListener('themechange', () => play(root.dataset.theme === 'dark' ? 'lampOff' : 'lampOn'));

  // Set up the audio engine during idle time so creating AudioContext
  // never blocks the first click or drag on the main thread.
  // Playback remains subject to the browser's user-gesture requirement.
  function warmup() {
    window.requestIdleCallback?.(() => {
      if (document.hidden || !enabled || !AudioEngine || audio) return;
      try {
        audio = new AudioEngine();
        if (audio.state === 'running') unlock.abort();
      } catch {}
    });
  }

  return { play, pans, warmup };
}
