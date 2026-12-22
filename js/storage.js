
import {
    normalizeGameState,
    MODES,
    DIFFICULTY_LEVELS,
    SYMBOLS
} from './game.js';

const PREFIX = 'ttt.v1';

export const STORAGE_KEYS = Object.freeze({
    settings: `${PREFIX}settings`,
    game: `${PREFIX}game`,
    stats: `${PREFIX}stats`,
    apiUsage: `${PREFIX}apiUsage`,
    aiUsage: `${PREFIX}aiUsage`
});

export const DEFAULT_SETTINGS = Object.freeze({
    theme: 'midnight',
    sound: true,
    mode: 'ai',
    difficulty: 'medium',
    playerSymbol: 'X'
});

export const DEFAULT_STATISTICS = Object.freeze({
    total: 0,
    wins: 0,
    losses: 0,
    draws: 0
});

const memoryFallback = new Map();

let storageAvailable = false;

try {
    const probeKey = `${PREFIX}__probe`;

    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);

    storageAvailable = true;
} catch (error) {
    storageAvailable = false;
}

export function isPersistenceAvailable() {
    return storageAvailable;
}

function readRaw(key) {
    if (!storageAvailable) {
        return memoryFallback.get(key) ?? null;
    }

    try {
        const value = window.localStorage.getItem(key);

        return value ?? memoryFallback.get(key) ?? null;
    } catch (error) {
        return memoryFallback.get(key) ?? null;
    }
}

function writeRaw(key, value) {
    if (!storageAvailable) {
        memoryFallback.set(key, value);
        return true;
    }

    try {
        window.localStorage.setItem(key, value);
        return true;
    } catch (error) {
        memoryFallback.set(key, value);
        return false;
    }
}

function removeRaw(key) {
    memoryFallback.delete(key);

    if (!storageAvailable) return;

    try {
        window.localStorage.removeItem(key);
    } catch (error) {
        // Ignore storage errors.
    }
}

export function readJSON(key, fallback = null) {
    const raw = readRaw(key);

    if (raw === null) return fallback;

    try {
        return JSON.parse(raw);
    } catch (error) {
        removeRaw(key);
        return fallback;
    }
}

export function writeJSON(key, value) {
    try {
        return writeRaw(key, JSON.stringify(value));
    } catch (error) {
        return false;
    }
}

export function removeKey(key) {
    removeRaw(key);
}

/* ---------------- Settings ---------------- */

export function sanitizeSettings(raw) {
    if (!raw || typeof raw !== 'object') {
        return { ...DEFAULT_SETTINGS };
    }

    const validThemes = [
        'midnight',
        'aurora',
        'ember',
        'tide',
        'daylight'
    ];

    const validModes = Object.values(MODES);
    const validDifficulties = Object.values(DIFFICULTY_LEVELS);
    const validSymbols = Object.values(SYMBOLS);

    return {
        theme: validThemes.includes(raw.theme)
            ? raw.theme
            : DEFAULT_SETTINGS.theme,

        sound: typeof raw.sound === 'boolean'
            ? raw.sound
            : DEFAULT_SETTINGS.sound,

        mode: validModes.includes(raw.mode)
            ? raw.mode
            : DEFAULT_SETTINGS.mode,

        difficulty: validDifficulties.includes(raw.difficulty)
            ? raw.difficulty
            : DEFAULT_SETTINGS.difficulty,

        playerSymbol: validSymbols.includes(raw.playerSymbol)
            ? raw.playerSymbol
            : DEFAULT_SETTINGS.playerSymbol
    };
}

export function loadSettings() {
    return sanitizeSettings(
        readJSON(STORAGE_KEYS.settings, null)
    );
}

export function saveSettings(settings) {
    return writeJSON(
        STORAGE_KEYS.settings,
        sanitizeSettings(settings)
    );
}

/* ---------------- Statistics ---------------- */

export function sanitizeStatistics(raw) {
    if (!raw || typeof raw !== 'object') {
        return { ...DEFAULT_STATISTICS };
    }

    const toCount = (value) => {
        return Number.isFinite(value) && value > 0
            ? Math.floor(value)
            : 0;
    };

    const wins = toCount(raw.wins);
    const losses = toCount(raw.losses);
    const draws = toCount(raw.draws);

    return {
        total: wins + losses + draws,
        wins,
        losses,
        draws
    };
}

export function loadStatistics() {
    return sanitizeStatistics(
        readJSON(STORAGE_KEYS.stats, null)
    );
}

export function saveStatistics(stats) {
    return writeJSON(
        STORAGE_KEYS.stats,
        sanitizeStatistics(stats)
    );
}

/* ---------------- Game Snapshot ---------------- */

export function loadGameSnapshot() {
    const raw = readJSON(STORAGE_KEYS.game, null);

    if (!raw) return null;

    const normalized = normalizeGameState(raw);

    if (!normalized) {
        removeRaw(STORAGE_KEYS.game);
        return null;
    }

    return normalized;
}

export function saveGameSnapshot(snapshot) {
    if (!snapshot) return false;

    return writeJSON(STORAGE_KEYS.game, {
        ...snapshot,
        savedAt: Date.now()
    });
}

export function clearGameSnapshot() {
    removeRaw(STORAGE_KEYS.game);
}
