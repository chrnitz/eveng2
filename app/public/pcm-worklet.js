// AudioWorklet: rechnet Mikrofon-Audio (meist 44,1 oder 48 kHz, float)
// auf 16 kHz, 16-bit, mono um und schickt Blöcke à 100 ms (3.200 Byte) –
// genau das Format, das die Even G2 liefert.
class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000; // sampleRate ist im Worklet global
    this.pos = 0;
    this.out = new Int16Array(1600); // 100 ms bei 16 kHz
    this.outIdx = 0;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;

    // Einfaches Downsampling durch Mittelwert über das Fenster
    while (this.pos < input.length) {
      const start = Math.floor(this.pos);
      const end = Math.min(input.length, Math.floor(this.pos + this.ratio));
      let sum = 0;
      let n = 0;
      for (let i = start; i < end; i++) {
        sum += input[i];
        n++;
      }
      const v = n ? sum / n : input[start] || 0;
      const s = Math.max(-1, Math.min(1, v));
      this.out[this.outIdx++] = s < 0 ? s * 0x8000 : s * 0x7fff;

      if (this.outIdx === this.out.length) {
        this.port.postMessage(this.out.buffer.slice(0));
        this.outIdx = 0;
      }
      this.pos += this.ratio;
    }
    this.pos -= input.length;
    return true;
  }
}

registerProcessor('pcm-worklet', PcmWorklet);
