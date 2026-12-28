// Hands microphone sound to the page in chunks of about 20 ms.
registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process([input]) {
    const ch = input[0];
    const len = ch ? ch.length : 128;
    if (this.n + len > this.buf.length) { this.port.postMessage(this.buf.slice(0, this.n)); this.n = 0; }
    if (ch) this.buf.set(ch, this.n); else this.buf.fill(0, this.n, this.n + len);
    this.n += len;
    return true;
  }
});
