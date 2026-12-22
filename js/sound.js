
const SOUND_CONFIG = Object.freeze({
    enabled: true,
    volume: 0.35
});

let audioContext = null;
let masterGain = null;
let soundEnabled = SOUND_CONFIG.enabled;
let soundVolume = SOUND_CONFIG.volume;

function getAudioContext() {
    if (typeof window === 'undefined') return null;

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return null;

    if (!audioContext) {
        audioContext = new AudioContextClass();

        masterGain = audioContext.createGain();
        masterGain.gain.value = soundVolume;
        masterGain.connect(audioContext.destination);
    }

    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
    }

    return audioContext;
}

function createTone({
    frequency = 440,
    duration = 0.1,
    type = 'sine',
    volume = 1,
    endFrequency = null
} = {}) {
    if (!soundEnabled) return;

    const context = getAudioContext();

    if (!context || !masterGain) return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    const now = context.currentTime;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);

    if (endFrequency !== null) {
        oscillator.frequency.exponentialRampToValueAtTime(
            Math.max(1, endFrequency),
            now + duration
        );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0001, volume),
        now + 0.01
    );

    gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + duration
    );

    oscillator.connect(gain);
    gain.connect(masterGain);

    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);

    oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
    };
}

export function initSound() {
    getAudioContext();
}

export function setSoundEnabled(enabled) {
    soundEnabled = Boolean(enabled);
}

export function isSoundEnabled() {
    return soundEnabled;
}

export function setSoundVolume(volume) {
    const value = Number(volume);

    if (!Number.isFinite(value)) return;

    soundVolume = Math.min(1, Math.max(0, value));

    if (masterGain && audioContext) {
        masterGain.gain.setTargetAtTime(
            soundVolume,
            audioContext.currentTime,
            0.02
        );
    }
}

export function getSoundVolume() {
    return soundVolume;
}

export function playClickSound() {
    createTone({
        frequency: 520,
        endFrequency: 390,
        duration: 0.07,
        type: 'sine',
        volume: 0.25
    });
}

export function playMoveSound() {
    createTone({
        frequency: 420,
        endFrequency: 620,
        duration: 0.1,
        type: 'triangle',
        volume: 0.3
    });
}

export function playWinSound() {
    if (!soundEnabled) return;

    createTone({
        frequency: 523.25,
        duration: 0.15,
        type: 'sine',
        volume: 0.3
    });

    setTimeout(() => {
        createTone({
            frequency: 659.25,
            duration: 0.15,
            type: 'sine',
            volume: 0.3
        });
    }, 140);

    setTimeout(() => {
        createTone({
            frequency: 783.99,
            duration: 0.25,
            type: 'sine',
            volume: 0.3
        });
    }, 280);
}

export function playDrawSound() {
    createTone({
        frequency: 330,
        endFrequency: 220,
        duration: 0.3,
        type: 'triangle',
        volume: 0.25
    });
}

export function playLoseSound() {
    createTone({
        frequency: 420,
        endFrequency: 180,
        duration: 0.4,
        type: 'sawtooth',
        volume: 0.15
    });
}

export function playErrorSound() {
    createTone({
        frequency: 180,
        endFrequency: 120,
        duration: 0.15,
        type: 'square',
        volume: 0.12
    });
}

export function stopAllSounds() {
    if (!audioContext) return;

    audioContext.suspend().catch(() => {});
}
