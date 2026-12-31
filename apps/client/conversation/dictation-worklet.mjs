/** Hands over what the microphone hears as 16-bit samples, a fifth of a second at a time, and what is left when asked to end. */
const LENGTH = 3200

registerProcessor('dictation', class extends AudioWorkletProcessor {
  constructor() {
    super()
    this.sound = new Int16Array(LENGTH)
    this.length = 0
    this.port.onmessage = () => {
      this.hand()
      this.port.postMessage(null)
    }
  }
  hand() {
    if (this.length) this.port.postMessage(this.sound.slice(0, this.length))
    this.length = 0
  }
  process([[heard]]) {
    for (const value of heard ?? []) {
      this.sound[this.length++] = Math.max(-1, Math.min(1, value)) * 32767
      if (this.length === LENGTH) this.hand()
    }
    return true
  }
})
