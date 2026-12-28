// Runs one take: the cast speaks, the actor is listened to, the wings help, everything but the wings is recorded.
import { match } from './match.js';
import { createCue } from './cue.js';
import { toWav } from './wav.js';
import { recorderFor } from './ui.js';
import { clip, treat } from './clips.js';

const SETTLE = 0.55;   // quiet needed before checking what was said
const RECHECK = 3;     // in a noisy room it never gets quiet, so check this often anyway
const HANG = 0.25;     // gaps between syllables that still count as speaking
const MAX_KEEP = 27;   // seconds of sound per check, under the 30 second limit
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

export class Rehearsal extends EventTarget {
  constructor({ scene, role, stream = null, demo = false }) {
    super();
    Object.assign(this, { scene, role, stream, demo, marks: [], floor: 0.003, live: true });
  }

  emit(type, detail = {}) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async prepare() {
    const ctx = this.ctx = new AudioContext();
    await ctx.resume();
    await ctx.audioWorklet.addModule('mic-worklet.js');
    this.clips = {};
    const names = this.scene.lines.flatMap((l, i) => l.who === this.role
      ? [`hint_${i}`, `full_${i}`, ...(l.cover ? [`cover_${i}`] : []), ...(this.demo ? [`line_${i}`] : [])] : [`line_${i}`]);
    let ready = 0;
    await Promise.all(names.map(async (n) => {
      const sound = await ctx.decodeAudioData(await clip(this.scene, n));
      this.clips[n] = this.scene.mine ? treat(ctx, sound, /^(hint|full)_/.test(n)) : sound;
      this.emit('ready', { done: ++ready, of: names.length });
    }));
    this.record = ctx.createMediaStreamDestination();
    this.cast = ctx.createGain();
    this.cast.connect(ctx.destination);
    this.cast.connect(this.record);
    this.ear = new AnalyserNode(ctx, { fftSize: 1024 }); // only to draw the cast's voices
    this.cast.connect(this.ear);
    // The wings are heard in the left ear only and never reach the recording.
    this.wings = ctx.createGain();
    this.wings.gain.value = 1.3;
    this.wings.connect(new StereoPannerNode(ctx, { pan: -0.7 })).connect(ctx.destination);
    this.voice = this.demo ? ctx.createGain() : ctx.createMediaStreamSource(this.stream);
    if (this.demo) this.voice.connect(ctx.destination);
    this.voice.connect(this.record);
    this.tap = new AudioWorkletNode(ctx, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
    this.voice.connect(this.tap);
    const mute = ctx.createGain(); // keeps the tap running without playing the actor back at them
    mute.gain.value = 0;
    this.tap.connect(mute).connect(ctx.destination);
    this.tap.port.onmessage = (e) => this.onSound?.(e.data);
  }

  play(name, bus) {
    return new Promise((done) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.clips[name];
      src.connect(bus);
      src.onended = done;
      this.playing = src;
      src.start();
    });
  }

  /** Learns how loud this room is when nobody speaks. */
  async listenToRoom(seconds = 1) {
    const levels = [];
    this.onSound = (d) => levels.push(rms(d));
    await sleep(seconds);
    this.onSound = null;
    levels.sort((a, b) => a - b);
    this.floor = levels[Math.floor(levels.length / 2)] ?? this.floor;
  }

  /** How loud the cast is right now. */
  get castLevel() {
    if (!this.ear) return 0;
    this.ear.getFloatTimeDomainData(this.earful ??= new Float32Array(this.ear.fftSize));
    return rms(this.earful);
  }

  get elapsed() { return this.t0 === undefined ? 0 : this.ctx.currentTime - this.t0; }

  /** Holds everything, the recording too, so a pause leaves no gap in the take. */
  async pause(hold) {
    if (this.recorder?.state !== (hold ? 'recording' : 'paused')) return;
    this.paused = hold;
    if (hold) { this.recorder.pause(); await this.ctx.suspend(); } else { await this.ctx.resume(); this.recorder.resume(); }
  }

  get threshold() { return Math.min(0.05, Math.max(0.006, this.floor * 3)); }

  startRecording() {
    const tracks = [...this.record.stream.getAudioTracks(), ...(this.stream?.getVideoTracks() ?? [])];
    this.recorder = recorderFor(new MediaStream(tracks));
    const parts = [];
    this.recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    this.finished = new Promise((r) => { this.recorder.onstop = () => r(new Blob(parts, { type: this.recorder.mimeType })); });
    return new Promise((r) => {
      this.recorder.onstart = () => { this.t0 = this.ctx.currentTime; r(); };
      this.recorder.start(1000);
    });
  }

  async run() {
    await this.listenToRoom();
    if (!this.live) return null;
    await this.startRecording();
    await sleep(0.4);
    for (let i = 0; i < this.scene.lines.length && this.live; i++) {
      const line = this.scene.lines[i], mine = line.who === this.role;
      const mark = { i, mine, start: this.ctx.currentTime - this.t0 };
      this.marks.push(mark);
      this.emit('line', { i, mine });
      if (mine) Object.assign(mark, await this.listen(i));
      else await this.play(`line_${i}`, this.cast);
      mark.end = this.ctx.currentTime - this.t0;
      this.emit('lineend', { i, ...mark });
      if (this.live) await sleep(mine ? 0.15 : 0.1);
    }
    const complete = this.live;
    if (complete) await sleep(0.8);
    if (this.recorder.state !== 'inactive') this.recorder.stop();
    const blob = await this.finished;
    this.close();
    return { blob, marks: this.marks, complete, role: this.role, demo: this.demo };
  }

  /** The actor's turn. Resolves once the line is said, or covered by the rest of the cast. */
  listen(i) {
    const line = this.scene.lines[i], rate = this.ctx.sampleRate;
    const now = () => this.ctx.currentTime;
    const cue = createCue({ wait: line.wait, now: now() });
    let sound = [], seconds = 0, loudAt = -1, checkedAt = -1, firstAt = null, voiced = 0;
    let checking = false, whispering = false, done = false, unchecked = false;

    return new Promise((resolve) => {
      const finish = (how) => {
        this.onSound = this.endTurn = this.please = null;
        resolve({ how, helped: cue.helped, unchecked, spokeAt: firstAt === null ? null : firstAt - this.t0 });
      };
      this.endTurn = () => finish('stopped');

      const check = async () => {
        checking = true;
        checkedAt = now();
        try {
          const res = await fetch(`api/hear?lang=${this.scene.lang}`, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: toWav(sound, rate) });
          if (!res.ok) throw new Error(res.status);
          const m = match(line.spoken ?? line.text, (await res.json()).text);
          if (m.done) done = true;
          this.emit('heard', { i, hit: m.hit });
        } catch {
          // Without a connection, trust anyone who spoke for about as long as the line takes.
          if (voiced > line.text.length * 0.045) done = unchecked = true;
          this.emit('trouble');
        }
        checking = false;
      };

      const whisper = async (kind) => {
        whispering = true;
        this.emit('whisper', { i, kind });
        await this.play(`${kind}_${i}`, this.wings);
        await sleep(0.2);
        whispering = false;
        this.emit('whispered', { i, kind });
      };

      /** The actor asks for the line instead of waiting for it. */
      this.please = () => { if (!done && !whispering) whisper(cue.ask(now())); };

      this.onSound = async (data) => {
        const t = now(), level = rms(data), length = data.length / rate;
        const loud = !whispering && level > this.threshold;
        if (loud) { loudAt = t; firstAt ??= t; voiced += length; }
        else if (!whispering) this.floor += (Math.min(level, 0.02) - this.floor) * 0.01;
        const speaking = loudAt >= 0 && t - loudAt < HANG;
        this.emit('level', { level, speaking });

        if (!whispering) {
          sound.push(data);
          seconds += length;
          // Before the first word keep only a moment of sound, so the start isn't clipped.
          while (seconds > (firstAt === null ? 0.4 : MAX_KEEP)) seconds -= sound.shift().length / rate;
        }
        if (done && !speaking) return finish(cue.helped ? 'whispered' : 'said');

        const fresh = loudAt > checkedAt;
        if (!checking && !done && fresh && voiced > 0.2 && (t - loudAt > SETTLE || (speaking && t - Math.max(checkedAt, firstAt) > RECHECK))) check();

        const action = done ? null : cue.tick(t, { speaking, busy: checking || whispering });
        if (action === 'cover') {
          this.onSound = this.please = null;
          this.emit('cover', { i });
          // In the actor's own script nobody makes up new words, so the scene just moves on.
          if (line.cover) await this.play(`cover_${i}`, this.cast);
          finish('covered');
        } else if (action) whisper(action);
      };
      if (this.demo) this.performDemo(i);
    });
  }

  /** Demo only: a recorded voice stands in for the actor and forgets one line on purpose. */
  async performDemo(i) {
    const mine = this.scene.lines.flatMap((l, n) => (l.who === this.role ? [n] : []));
    if (i === mine[Math.min(1, mine.length - 1)]) await new Promise((r) => this.addEventListener('whispered', r, { once: true }));
    await sleep(0.5);
    if (this.live) this.play(`line_${i}`, this.voice);
  }

  stop() {
    this.live = false;
    if (this.paused) this.ctx.resume(); // a sound can only end while the clock runs
    try { this.playing?.stop(); } catch { /* already ended */ }
    this.endTurn?.();
  }

  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx?.state !== 'closed') this.ctx?.close();
  }
}

function rms(d) {
  let s = 0;
  for (const x of d) s += x * x;
  return Math.sqrt(s / d.length);
}
