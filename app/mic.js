// Runs on the audio thread: turns the microphone into pieces of 960 samples at 8 kHz.
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Int16Array(960); this.n = 0; this.sum = 0; this.count = 0; this.at = 0; this.port.onmessage = () => { this.port.postMessage(this.out.slice(0, this.n)); this.port.postMessage(null); this.over = true } }
  process([input]) {
    if (this.over) return false
    const x = input[0]; if (!x) return true
    for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.count++; this.at += 8000 / sampleRate
      if (this.at >= 1) { this.at -= 1; this.out[this.n++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 32767; this.sum = this.count = 0; if (this.n === 960) { this.port.postMessage(this.out.slice()); this.n = 0 } }
    }
    return true
  }
})
