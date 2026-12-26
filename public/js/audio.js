// Effets sonores synthétisés (WebAudio) — aucun fichier à charger.

let ctx = null;
let master = null;
let muted = false;
try { muted = localStorage.getItem('1024.muted') === '1'; } catch { /* stockage indisponible */ }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('1024.muted', m ? '1' : '0'); } catch { /* ignore */ }
}
export function unlock() { if (!muted) ac(); }

function tone(freq, start, dur, { type = 'square', vol = 0.25, slide = 0, attack = 0.005 } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(start, dur, { vol = 0.2, freq = 2000, q = 1, type = 'bandpass' } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

const SFX = {
  select: () => tone(880, 0, 0.05, { type: 'triangle', vol: 0.12 }),
  card: () => noise(0, 0.09, { vol: 0.25, freq: 3000, q: 0.7 }),
  draw: () => { noise(0, 0.06, { vol: 0.15, freq: 4500, q: 0.8 }); },
  distance: (value = 64) => {
    const n = Math.round(Math.log2(value / 8)); // 16→1 … 256→5
    for (let i = 0; i < n; i++) tone(520 + i * 140, i * 0.06, 0.07, { vol: 0.13 });
    noise(0, 0.08, { vol: 0.15, freq: 3000 });
  },
  bond: () => {
    // Deux débits qui montent ensemble
    for (let i = 0; i < 4; i++) { tone(440 + i * 130, i * 0.06, 0.08, { vol: 0.11 }); tone(660 + i * 195, i * 0.06 + 0.02, 0.08, { type: 'triangle', vol: 0.12 }); }
    noise(0, 0.12, { vol: 0.14, freq: 2400 });
  },
  contract: () => [659, 880, 1109].forEach((f, i) => tone(f, i * 0.09, 0.28, { type: 'triangle', vol: 0.17 })),
  dialup: () => {
    // Clin d'œil : le crissement du modem 56k
    tone(1375, 0, 0.18, { type: 'sine', vol: 0.12 });
    tone(2100, 0.2, 0.25, { type: 'sine', vol: 0.1 });
    noise(0.45, 0.35, { vol: 0.12, freq: 1800, q: 3 });
    tone(980, 0.5, 0.3, { type: 'sawtooth', vol: 0.05, slide: 600 });
  },
  hazard: () => { tone(180, 0, 0.25, { type: 'sawtooth', vol: 0.2, slide: -90 }); noise(0, 0.15, { vol: 0.15, freq: 600 }); },
  hit: () => { tone(110, 0, 0.4, { type: 'sawtooth', vol: 0.28, slide: -60 }); tone(116, 0, 0.4, { type: 'square', vol: 0.12, slide: -60 }); noise(0, 0.3, { vol: 0.2, freq: 400 }); },
  remedy: () => { tone(523, 0, 0.1, { type: 'triangle', vol: 0.2 }); tone(784, 0.09, 0.16, { type: 'triangle', vol: 0.2 }); },
  safety: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.25, { type: 'triangle', vol: 0.18 })),
  hotfix: () => {
    for (let i = 0; i < 3; i++) { tone(1200, i * 0.16, 0.08, { vol: 0.15 }); tone(900, i * 0.16 + 0.08, 0.08, { vol: 0.15 }); }
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5 + i * 0.06, 0.4, { type: 'triangle', vol: 0.16 }));
  },
  turn: () => { tone(988, 0, 0.12, { type: 'sine', vol: 0.18 }); tone(1319, 0.1, 0.2, { type: 'sine', vol: 0.16 }); },
  discard: () => { noise(0, 0.12, { vol: 0.18, freq: 1200, q: 0.5 }); tone(300, 0, 0.1, { type: 'triangle', vol: 0.08, slide: -150 }); },
  error: () => tone(160, 0, 0.14, { type: 'square', vol: 0.12 }),
  win: () => {
    const seq = [523, 659, 784, 1047, 784, 1047, 1319];
    seq.forEach((f, i) => tone(f, i * 0.11, 0.2, { vol: 0.14 }));
    tone(1568, seq.length * 0.11, 0.6, { type: 'triangle', vol: 0.18 });
  },
  lose: () => [392, 370, 349, 311].forEach((f, i) => tone(f, i * 0.28, 0.3, { type: 'sawtooth', vol: 0.1, slide: i === 3 ? -80 : 0 })),
  shuffle: () => { for (let i = 0; i < 6; i++) noise(i * 0.07, 0.06, { vol: 0.14, freq: 3500 + i * 200, q: 0.8 }); },
  ring: () => {
    // Sonnerie de téléphone : deux trilles 440 + 480 Hz
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 8; i++) {
        tone(440, r * 0.55 + i * 0.05, 0.045, { type: 'sine', vol: 0.12 });
        tone(480, r * 0.55 + i * 0.05, 0.045, { type: 'sine', vol: 0.1 });
      }
    }
  },
  hack: () => { [880, 1320, 660, 1760].forEach((f, i) => tone(f, i * 0.045, 0.06, { type: 'square', vol: 0.09 })); noise(0, 0.1, { vol: 0.08, freq: 5000 }); },
  event: () => { tone(440, 0, 0.18, { type: 'sawtooth', vol: 0.12 }); tone(330, 0.2, 0.18, { type: 'sawtooth', vol: 0.12 }); tone(440, 0.4, 0.3, { type: 'sawtooth', vol: 0.12 }); },
  heartbeat: () => { for (let i = 0; i < 3; i++) { tone(70, i * 0.55, 0.12, { type: 'sine', vol: 0.4 }); tone(60, i * 0.55 + 0.16, 0.14, { type: 'sine', vol: 0.3 }); } },
  emote: () => tone(1500, 0, 0.05, { type: 'sine', vol: 0.1 }),
  extension: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.05, 0.18, { type: 'square', vol: 0.1 })),
};

/** Petite mélodie chiptune (fréquences en Hz). */
export function melody(notes, type = 'square') {
  if (muted) return;
  try { notes.forEach((f, i) => tone(f, i * 0.15, 0.14, { type, vol: 0.13 })); } catch { /* ignore */ }
}

export function sfx(name, arg) {
  if (muted) return;
  try { SFX[name]?.(arg); } catch { /* audio indisponible */ }
}
