
import {
    loadSettings,
    saveSettings,
    sanitizeSettings,
    DEFAULT_SETTINGS
} from './storage.js';

/* Theme definitions */

export const THEMES = Object.freeze([
    {
        id: 'midnight',
        label: 'Midnight',
        bg: '#0e1730',
        x: '#5eead4',
        o: '#fb7185'
    },
    {
        id: 'aurora',
        label: 'Aurora',
        bg: '#150f2c',
        x: '#34d399',
        o: '#a78bfa'
    },
    {
        id: 'ember',
        label: 'Ember',
        bg: '#1c110e',
        x: '#fb923c',
        o: '#f43f5e'
    },
    {
        id: 'tide',
        label: 'Tide',
        bg: '#0a2230',
        x: '#38bdf8',
        o: '#facc15'
    },
    {
        id: 'daylight',
        label: 'Daylight',
        bg: '#f1f5f9',
        x: '#0d9488',
        o: '#e11d48'
    }
]);

let currentSettings = { ...DEFAULT_SETTINGS };

const subscribers = new Set();

/* Initialize settings */

export function initSettings() {
    currentSettings = loadSettings();

    applyTheme(currentSettings.theme);

    notifySubscribers();

    return getSettings();
}

/* Get current settings */

export function getSettings() {
    return { ...currentSettings };
}

/* Find theme information */

export function getThemeMeta(themeId) {
    return THEMES.find(theme => theme.id === themeId)
        ?? THEMES[0];
}

/* Apply theme to document */

export function applyTheme(themeId) {
    const theme = getThemeMeta(themeId);

    document.documentElement.dataset.theme = theme.id;

    return theme;
}

/* Notify subscribers */

function notifySubscribers() {
    const settings = getSettings();

    subscribers.forEach(callback => {
        callback(settings);
    });
}

/* Update settings */

export function updateSettings(changes = {}) {
    currentSettings = sanitizeSettings({
        ...currentSettings,
        ...changes
    });

    applyTheme(currentSettings.theme);

    saveSettings(currentSettings);

    notifySubscribers();

    return getSettings();
}

/* Change to next theme */

export function cycleTheme() {
    const currentIndex = THEMES.findIndex(
        theme => theme.id === currentSettings.theme
    );

    const nextIndex = (currentIndex + 1) % THEMES.length;

    const nextTheme = THEMES[nextIndex];

    updateSettings({
        theme: nextTheme.id
    });

    return nextTheme;
}

/* Subscribe to settings changes */

export function subscribeSettings(callback) {
    if (typeof callback !== 'function') {
        throw new TypeError('Callback must be a function.');
    }

    subscribers.add(callback);

    return function unsubscribe() {
        subscribers.delete(callback);
    };
}
