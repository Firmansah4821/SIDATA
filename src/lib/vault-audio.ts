/**
 * Pure Web Audio API mechanical & hydraulic synthesizer for the SIDATA Digital Vault.
 * Zero external audio assets; invoked strictly upon explicit user interaction
 * and wrapped defensively in try-catch to avoid errors in restricted environments.
 */

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function playVaultOpenSound(): void {
  try {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // Master gain node — refined low volume (0.12)
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.12, now);
    masterGain.connect(ctx.destination);

    // ── Layer 1: Mechanical lock click (0.00s – 0.15s, 180Hz -> 60Hz) ──
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(180, now);
    clickOsc.frequency.exponentialRampToValueAtTime(60, now + 0.15);

    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(1.0, now + 0.008);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    clickOsc.connect(clickGain);
    clickGain.connect(masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.16);

    // Crisp metallic latch overtone (0.00s – 0.05s)
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'sine';
    latchOsc.frequency.setValueAtTime(760, now);
    latchOsc.frequency.exponentialRampToValueAtTime(280, now + 0.05);

    latchGain.gain.setValueAtTime(0.001, now);
    latchGain.gain.linearRampToValueAtTime(0.32, now + 0.005);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    latchOsc.connect(latchGain);
    latchGain.connect(masterGain);
    latchOsc.start(now);
    latchOsc.stop(now + 0.06);

    // ── Layer 2: Subtle wheel mechanism whir (0.25s – 0.65s) ──
    const wheelStart = now + 0.25;
    const wheelOsc = ctx.createOscillator();
    const wheelFilter = ctx.createBiquadFilter();
    const wheelGain = ctx.createGain();

    wheelOsc.type = 'triangle';
    wheelOsc.frequency.setValueAtTime(115, wheelStart);
    wheelOsc.frequency.linearRampToValueAtTime(195, wheelStart + 0.22);
    wheelOsc.frequency.exponentialRampToValueAtTime(130, wheelStart + 0.42);

    wheelFilter.type = 'lowpass';
    wheelFilter.frequency.setValueAtTime(420, wheelStart);

    wheelGain.gain.setValueAtTime(0.001, wheelStart);
    wheelGain.gain.linearRampToValueAtTime(0.28, wheelStart + 0.08);
    wheelGain.gain.exponentialRampToValueAtTime(0.001, wheelStart + 0.42);

    wheelOsc.connect(wheelFilter);
    wheelFilter.connect(wheelGain);
    wheelGain.connect(masterGain);
    wheelOsc.start(wheelStart);
    wheelOsc.stop(wheelStart + 0.44);

    // ── Layer 3: Soft hydraulic / futuristic door hum (0.55s – 1.35s, 220Hz -> 440Hz) ──
    const humStart = now + 0.55;
    const humDuration = 0.8;

    const humOscPrimary = ctx.createOscillator();
    const humOscWarm = ctx.createOscillator();
    const humFilter = ctx.createBiquadFilter();
    const humGain = ctx.createGain();

    humOscPrimary.type = 'sine';
    humOscPrimary.frequency.setValueAtTime(220, humStart);
    humOscPrimary.frequency.exponentialRampToValueAtTime(440, humStart + humDuration);

    humOscWarm.type = 'triangle';
    humOscWarm.frequency.setValueAtTime(221.5, humStart);
    humOscWarm.frequency.exponentialRampToValueAtTime(442.5, humStart + humDuration);

    humFilter.type = 'lowpass';
    humFilter.frequency.setValueAtTime(580, humStart);
    humFilter.frequency.linearRampToValueAtTime(1150, humStart + humDuration * 0.7);

    humGain.gain.setValueAtTime(0.001, humStart);
    humGain.gain.linearRampToValueAtTime(0.75, humStart + 0.16);
    humGain.gain.setValueAtTime(0.68, humStart + humDuration * 0.65);
    humGain.gain.exponentialRampToValueAtTime(0.001, humStart + humDuration);

    humOscPrimary.connect(humFilter);
    humOscWarm.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(masterGain);

    humOscPrimary.start(humStart);
    humOscWarm.start(humStart);
    humOscPrimary.stop(humStart + humDuration + 0.02);
    humOscWarm.stop(humStart + humDuration + 0.02);

    // Release AudioContext cleanly after sequence finishes
    window.setTimeout(() => {
      try {
        if (ctx.state !== 'closed') {
          void ctx.close().catch(() => {});
        }
      } catch {
        // Ignore cleanup errors
      }
    }, 1700);
  } catch {
    // Gracefully degrade when Web Audio is unavailable or blocked
  }
}
