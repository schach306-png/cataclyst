/**
 * sound_effects.js
 * Generates telephone call sounds and DTMF tones dynamically using the Web Audio API.
 * Free, offline, and self-contained.
 */

class SoundEffects {
  constructor() {
    this.ctx = null;
    this.ringInterval = null;
    this.activeRingOscillators = [];
    this.activeRingGain = null;
  }

  // Lazy-initialize audio context to comply with browser autoplay policies
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /**
   * Plays a DTMF tone for dialpad inputs (1, 2, 3, etc.)
   * DTMF combines a low frequency row and a high frequency column.
   */
  playDTMF(digit) {
    this.init();
    
    // DTMF Frequency Map
    const dtmfFreqs = {
      '1': [697, 1209],
      '2': [697, 1336],
      '3': [697, 1477],
      '4': [770, 1209],
      '5': [770, 1336],
      '6': [770, 1477],
      '7': [852, 1209],
      '8': [852, 1336],
      '9': [852, 1477],
      '*': [941, 1209],
      '0': [941, 1336],
      '#': [941, 1477]
    };

    const freqs = dtmfFreqs[digit];
    if (!freqs) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc1.frequency.value = freqs[0];
    osc2.frequency.value = freqs[1];

    // DTMF tones use sine waves
    osc1.type = 'sine';
    osc2.type = 'sine';

    gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
    // Smooth fade in and out to prevent popping clicks
    gainNode.gain.linearRampToValueAtTime(0.08, this.ctx.currentTime + 0.02);
    gainNode.gain.setValueAtTime(0.08, this.ctx.currentTime + 0.18);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.25);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc1.start();
    osc2.start();

    osc1.stop(this.ctx.currentTime + 0.25);
    osc2.stop(this.ctx.currentTime + 0.25);
  }

  /**
   * Triggers a single 2-second telephone ring cycle.
   * Ring tone combines 440Hz and 480Hz.
   */
  playSingleRing() {
    this.init();
    
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc1.frequency.value = 440;
    osc2.frequency.value = 480;

    osc1.type = 'sine';
    osc2.type = 'sine';

    gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.12, this.ctx.currentTime + 0.1);
    gainNode.gain.setValueAtTime(0.12, this.ctx.currentTime + 1.9);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 2.0);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc1.start();
    osc2.start();

    osc1.stop(this.ctx.currentTime + 2.0);
    osc2.stop(this.ctx.currentTime + 2.0);

    this.activeRingOscillators.push(osc1, osc2);
    this.activeRingGain = gainNode;
  }

  /**
   * Starts looping the ring tone every 6 seconds (2s ring, 4s silence).
   */
  startRinging() {
    this.init();
    this.stopRinging(); // Ensure no overlapping intervals

    // Play immediately
    this.playSingleRing();

    // Loop
    this.ringInterval = setInterval(() => {
      this.playSingleRing();
    }, 6000);
  }

  /**
   * Stops the ring loop and cuts off any currently playing ring tone.
   */
  stopRinging() {
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }

    if (this.activeRingGain) {
      try {
        this.activeRingGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.activeRingGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);
      } catch (e) {
        // Safe catch if audio nodes are already disposed
      }
      this.activeRingGain = null;
    }

    this.activeRingOscillators.forEach(osc => {
      try {
        osc.stop();
      } catch (e) {
        // Safe catch
      }
    });
    this.activeRingOscillators = [];
  }

  /**
   * Plays a click sound to simulate connection pickup.
   */
  playConnect() {
    this.init();
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(600, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.05);

    gainNode.gain.setValueAtTime(0.05, this.ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.06);
  }

  /**
   * Plays a high pitched beep to signal that the microphone is active and listening.
   */
  playMicBeep() {
    this.init();
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, this.ctx.currentTime);

    gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.03, this.ctx.currentTime + 0.01);
    gainNode.gain.setValueAtTime(0.03, this.ctx.currentTime + 0.08);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.12);
  }

  /**
   * Plays a call disconnected tone (3 busy-signal pulses).
   */
  playDisconnect() {
    this.init();
    
    const playBusyTone = (delay) => {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc1.frequency.value = 480;
      osc2.frequency.value = 620;

      osc1.type = 'sine';
      osc2.type = 'sine';

      const startTime = this.ctx.currentTime + delay;
      const duration = 0.5;

      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.08, startTime + 0.05);
      gainNode.gain.setValueAtTime(0.08, startTime + duration - 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      osc1.start(startTime);
      osc2.start(startTime);

      osc1.stop(startTime + duration);
      osc2.stop(startTime + duration);
    };

    // Play 3 pulses spaced by 1 second (0.5s play, 0.5s silent)
    playBusyTone(0);
    playBusyTone(1.0);
    playBusyTone(2.0);
  }
}

// Export class or make it global
window.SoundEffects = SoundEffects;
