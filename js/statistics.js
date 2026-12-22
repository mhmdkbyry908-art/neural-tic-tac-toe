
import {
    loadStatistics,
    saveStatistics,
    DEFAULT_STATISTICS
} from './storage.js';

let statistics = {
    ...DEFAULT_STATISTICS
};

const listeners = new Set();

function notify() {
    const snapshot = getStatistics();

    listeners.forEach((listener) => {
        listener(snapshot);
    });
}

function save() {
    saveStatistics(statistics);
    notify();
}

function normalizeNumber(value) {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
        return 0;
    }

    return Math.floor(number);
}

export function initStatistics() {
    statistics = {
        ...DEFAULT_STATISTICS,
        ...loadStatistics()
    };

    statistics.wins = normalizeNumber(statistics.wins);
    statistics.losses = normalizeNumber(statistics.losses);
    statistics.draws = normalizeNumber(statistics.draws);
    statistics.totalGames = normalizeNumber(
        statistics.totalGames
    );

    return getStatistics();
}

export function getStatistics() {
    const wins = statistics.wins;
    const losses = statistics.losses;
    const draws = statistics.draws;

    const totalGames = wins + losses + draws;

    const winRate = totalGames > 0
        ? Math.round((wins / totalGames) * 100)
        : 0;

    return {
        wins,
        losses,
        draws,
        totalGames,
        winRate
    };
}

export function recordWin() {
    statistics.wins++;
    statistics.totalGames = statistics.wins +
        statistics.losses +
        statistics.draws;

    save();
}

export function recordLoss() {
    statistics.losses++;
    statistics.totalGames = statistics.wins +
        statistics.losses +
        statistics.draws;

    save();
}

export function recordDraw() {
    statistics.draws++;
    statistics.totalGames = statistics.wins +
        statistics.losses +
        statistics.draws;

    save();
}

export function resetStatistics() {
    statistics = {
        ...DEFAULT_STATISTICS
    };

    save();
}

export function subscribeStatistics(callback) {
    if (typeof callback !== 'function') {
        return () => {};
    }

    listeners.add(callback);

    return () => {
        listeners.delete(callback);
    };
}

export function getStatisticsSummary() {
    const stats = getStatistics();

    return {
        ...stats,
        averageResult: stats.totalGames > 0
            ? Math.round(
                ((stats.wins + stats.draws * 0.5) /
                stats.totalGames) * 100
            )
            : 0
    };
}

export function renderStatistics(container) {
    if (!container) return;

    const stats = getStatistics();

    const elements = {
        wins: container.querySelector('[data-stat="wins"]'),
        losses: container.querySelector('[data-stat="losses"]'),
        draws: container.querySelector('[data-stat="draws"]'),
        total: container.querySelector('[data-stat="total"]'),
        winRate: container.querySelector('[data-stat="win-rate"]')
    };

    if (elements.wins) {
        elements.wins.textContent = stats.wins;
    }

    if (elements.losses) {
        elements.losses.textContent = stats.losses;
    }

    if (elements.draws) {
        elements.draws.textContent = stats.draws;
    }

    if (elements.total) {
        elements.total.textContent = stats.totalGames;
    }

    if (elements.winRate) {
        elements.winRate.textContent = `${stats.winRate}%`;
    }
}

export function getStatisticsData() {
    return {
        ...getStatistics(),
        updatedAt: new Date().toISOString()
    };
}
