// One symbol per eighth note. Numbers are scale degrees, "-" holds a note.
// The first digit in each bar is the chord root, followed by the lead line.
const phrases = {
  A: ['13-5-6-53', '61--.3-5-', '46-8--654', '55----.23',
      '15-3-2-13', '37--.5-3-', '44-68--64', '55---2-..'],
  B: ['48--6--..', '15----.35', '26-42--34', '52----.56',
      '38-75--3-', '66---5-3-', '24-32--4-', '55---7---'],
  C: ['11.3.5--3', '67-6.3.1.', '42-4.6--4', '55.7.2-..',
      '61.3.6.53', '35-3.2.3.', '44.6.8-64', '57--5--..'],
  D: ['63--.1---', '35---3-..', '48--6--4-', '12-3---..',
      '24---6-..', '38--7--5-', '46-4---3-', '52---5-..']
};

// Tempo, MIDI tonic, 32-bar form, lead timbre, percussion intensity, minor mode.
const songs = [
  [112, 62, 'ABCA', 'bell', 1],       // title
  [106, 60, 'ABDA', 'pluck', 1],
  [98, 65, 'BDBA', 'flute', .6],
  [121, 57, 'CACD', 'pluck', 1.5, true],
  [91, 63, 'DBAD', 'bell', .4],
  [110, 64, 'BACA', 'bell', .8],
  [104, 59, 'DCBC', 'flute', 1, true],
  [125, 62, 'CCAD', 'pluck', 1.6, true],
  [114, 60, 'BDAC', 'flute', 1],
  [118, 64, 'CDCA', 'bell', 1.4, true],
  [128, 65, 'ACBA', 'pluck', 1.4]
];
const major = [0, 2, 4, 5, 7, 9, 11];
const minor = [0, 2, 3, 5, 7, 8, 10];
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const volume = (v, fallback) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;

// Arpeggios use the current key so rewards harmonize with the backing track.
const chimes = {
  start: [.072, [1, 3, 5, 8]],
  star: [.075, [8, 12, 15]],
  checkpoint: [.098, [5, 8, 10, 12]],
  goal: [.102, [1, 3, 5, 8, 0, 5, 8, 10, 12, 0, 8]],
  skin: [.065, [3, 5, 8, 10, 12]],
  medal: [.085, [8, 10, 12, 15]]
};

function noiseBuffer(ctx) {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 617;
  for (let i = 0; i < data.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    data[i] = (seed / 2147483648) * (.8 + .2 * Math.sin(2 * Math.PI * 7 * i / data.length));
  }
  return noise;
}

function bus(ctx, output, gain = 0) {
  const node = ctx.createGain();
  node.gain.value = gain;
  node.connect(output);
  return node;
}

// All one-shot sources finish by themselves on the audio clock.
function envelope(src, output, t, length, peak, hold = 0) {
  const amp = bus(output.context, output);
  const gain = amp.gain;
  gain.setValueAtTime(0, t);
  gain.linearRampToValueAtTime(peak, t + .008);
  if (hold) gain.linearRampToValueAtTime(peak * .55, t + hold);
  gain.exponentialRampToValueAtTime(.0001, t + length);
  src.connect(amp);
  src.start(t);
  src.stop(t + length);
}

function tone(output, t, frequency, length, peak, type = 'sine', slide, hold) {
  const src = output.context.createOscillator();
  src.type = type;
  src.frequency.setValueAtTime(frequency, t);
  if (slide) src.frequency.exponentialRampToValueAtTime(slide, t + length * .8);
  envelope(src, output, t, length, peak, hold);
}

export class GameAudio {
  constructor() {
    this.music = .55;
    this.sfx = .75;
    this.muted = this.hidden = this.paused = false;
    this.scene(-1);
  }

  unlock() {
    // Some browser policies reject construction, others reject resume().
    let ctx = this.ctx;
    try {
      if (!ctx) {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) return;
        ctx = new Audio({ latencyHint: 'interactive' });
        this.master = bus(ctx, ctx.destination);
        this.bgm = bus(ctx, this.master);
        this.fx = bus(ctx, this.master);
        this.noise = noiseBuffer(ctx);
        this.wheel = ctx.createBufferSource();
        this.wheel.buffer = this.noise;
        this.wheel.loop = true;
        this.filter = ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.wheelGain = bus(ctx, this.fx);
        this.wheel.connect(this.filter);
        this.filter.connect(this.wheelGain);
        this.wheel.start();
        this.ctx = ctx;
        ctx.onstatechange = () => this.sync();
        this.sync();
      }
      if (ctx.state === 'suspended' && !this.waking) {
        this.waking = ctx.resume().catch(() => {}).finally(() => { this.waking = null; });
      }
    } catch {
      if (!this.ctx) ctx?.close?.().catch(() => {});
    }
  }

  configure({ music, sfx, muted } = {}) {
    this.music = volume(music, this.music);
    this.sfx = volume(sfx, this.sfx);
    if (typeof muted === 'boolean') this.muted = muted;
    this.sync();
  }

  scene(index) {
    const song = songs[index + 1] || songs[0];
    if (song === this.song) return;
    this.song = song;
    this.step = 0;
    this.interval = 30 / song[0];
    const scale = song[5] ? minor : major;
    this.pitch = n => hz(song[1] + 12 * Math.floor((n - 1) / 7) + scale[(n + 6) % 7]);
    if (!this.ctx) return;
    // Fade out notes already queued for the previous scene.
    this.bgm.gain.setTargetAtTime(0, this.ctx.currentTime, .03);
    this.bgm = bus(this.ctx, this.master);
    this.next = this.ctx.currentTime + .12;
    this.roll(0, false);
    this.sync();
  }

  pause(value) { this.paused = value; this.sync(); }
  suspend(value) { this.hidden = value; this.sync(); }

  sync() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const silent = this.hidden || this.muted || this.ctx.state !== 'running';
    this.master.gain.setTargetAtTime(silent ? 0 : .85, t, .012);
    this.bgm.gain.setTargetAtTime(this.music * (this.paused ? .28 : 1), t, .035);
    this.fx.gain.setTargetAtTime(this.sfx, t, .015);
    if (silent || this.paused || !this.sfx) this.roll(0, false);
    if (silent || !this.music) {
      clearInterval(this.timer);
      this.timer = null;
    } else if (!this.timer) {
      this.next = t + .05;
      this.schedule();
      this.timer = setInterval(() => this.schedule(), 85);
    }
  }

  // A short look-ahead keeps music off the rendering and physics clocks.
  schedule() {
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + .02; // no backlog after a stall
    while (this.next < now + .22) {
      this.beat(this.step, this.next);
      this.next += this.interval;
      this.step = (this.step + 1) % 256;
    }
  }

  beat(step, t) {
    const [, , form, voice, drums] = this.song;
    const bar = phrases[form[step >> 6]][(step >> 3) % 8];
    const i = step % 8;
    const root = Number(bar[0]);
    const out = this.bgm;
    const d = this.interval;
    // Alternating bass and syncopated broken chords.
    if (i === 0 || i === 4) {
      tone(out, t, this.pitch(root + (i ? 4 : 0)) / 4, 3.8 * d, .125, 'triangle', 0, 1.7 * d);
      tone(out, t, 126, .17, drums * .084, 'sine', 44);
    }
    if (i % 2) {
      const offset = [2, 4, 7, 4][i >> 1];
      tone(out, t, this.pitch(root + offset) / 2, 2.8 * d, .07, 'triangle');
      this.hiss(out, t, .07, drums * .012);
    } else if (i === 2 || i === 6) {
      this.hiss(out, t, .145, drums * .028);
    }
    const note = Number(bar[i + 1]);
    if (!note) return;
    let ticks = 1;
    while (bar[i + 1 + ticks] === '-') ticks++;
    const f = this.pitch(note);
    const duration = ticks * d;
    const flute = voice === 'flute';
    const peak = step >= 128 && step < 192 ? .078 : .106;
    tone(out, t, f, duration + .23, peak, voice === 'pluck' ? 'triangle' : 'sine', 0,
      duration * (flute ? .8 : .36));
    if (!flute) tone(out, t, f * 2, voice === 'bell' ? .42 : .12, .028);
  }

  hiss(output, t, duration, peak) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    envelope(src, output, t, duration, peak);
  }

  roll(speed, grounded, surface) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const v = volume(speed / 15, 0);
    if (!grounded || v < .025 || this.hidden || this.muted || this.paused || !this.sfx) {
      if (this.rolling) this.wheelGain.gain.setTargetAtTime(0, t, .025);
      this.rolling = false;
      return;
    }
    if (this.rolling && t - this.lastRoll < .04) return;
    this.lastRoll = t;
    this.rolling = true;
    const ice = surface === 'ice';
    const hard = surface === 'conveyor' || surface === 'boost';
    this.wheel.playbackRate.setTargetAtTime(.36 + 1.35 * v, t, .04);
    this.filter.frequency.setTargetAtTime((ice ? 1250 : hard ? 610 : 240) + 490 * v, t, .04);
    this.wheelGain.gain.setTargetAtTime(v * (ice ? .06 : surface === 'crumble' ? .22 : .15), t, .045);
  }

  play(name) {
    if (!this.ctx || this.hidden || this.muted || !this.sfx || this.ctx.state === 'closed') return;
    if (this.ctx.state !== 'running' && !this.waking) return;
    const t = this.ctx.currentTime + .002;
    const out = this.fx;
    const chime = chimes[name];
    if (chime) {
      const [spacing, notes] = chime;
      notes.forEach((note, i) => {
        if (!note) return;
        const at = t + spacing * i;
        const f = this.pitch(note);
        tone(out, at, f, i === notes.length - 1 ? .82 : .41, .19, 'sine', 0, .055);
        tone(out, at, f * 2, .24, .045);
      });
      return;
    }
    switch (name) {
      case 'click': tone(out, t, 770, .085, .165, 'sine', 1050); break;
      case 'jump': tone(out, t, 295, .255, .215, 'triangle', 880, .082); break;
      case 'land':
        tone(out, t, 153, .18, .27, 'sine', 51);
        this.hiss(out, t, .09, .086);
        break;
      case 'fall': tone(out, t, 430, .54, .2, 'triangle', 72, .255); break;
      case 'retry': tone(out, t, 530, .19, .175, 'sine', 265); break;
      case 'boost':
        this.hiss(out, t, .35, .072);
        tone(out, t, 134, .38, .195, 'triangle', 708, .143);
        break;
      case 'spring':
        tone(out, t, 175, .33, .22, 'triangle', 975, .16);
        tone(out, t + .14, 465, .285, .11, 'sine', 1370, .09);
        break;
      case 'crack':
        this.hiss(out, t, .058, .12);
        tone(out, t, 610, .065, .115, 'triangle', 180);
        break;
      case 'break':
        this.hiss(out, t, .235, .155);
        tone(out, t, 122, .20, .19, 'triangle', 51);
        tone(out, t + .096, 90, .25, .19, 'triangle', 37);
        break;
    }
  }
}
