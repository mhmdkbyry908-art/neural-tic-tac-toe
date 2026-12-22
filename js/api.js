
import {
    readJSON,
    writeJSON,
    STORAGE_KEYS
} from './storage.js';

import {
    getEmptyCells,
    boardToKey
} from './game.js';

/* ---------------- API Configuration ---------------- */

const API_CONFIG = Object.freeze({
    endpoint: 'https://qsse.ir/chat/api.php?action=dev',

    model: 'z-ai/glm-5.3-flash',

    // Do not put a real secret token in a public frontend.
    token: 'prn_267_1942c520e9cf41ed66fc55c9a8fd60ca32587f78e0be33648db3ffe92400021d',

    timeoutMs: 60000,
    cooldownMs: 1500,
    maxRequestsPerDay: 60,
    cacheLimit: 40
});

export const API_MODEL = API_CONFIG.model;

export const API_LIMITS = Object.freeze({
    cooldownMs: API_CONFIG.cooldownMs,
    maxRequestsPerDay: API_CONFIG.maxRequestsPerDay
});

/* ---------------- API Errors ---------------- */

export class ApiError extends Error {
    constructor(code, message) {
        super(message);

        this.name = 'ApiError';
        this.code = code;
    }
}

/* ---------------- Usage Management ---------------- */

function dayKey(date = new Date()) {
    const year = date.getFullYear();

    const month = String(date.getMonth() + 1).padStart(2, '0');

    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

function loadUsage() {
    const raw = readJSON(STORAGE_KEYS.apiUsage, null);

    if (!raw || raw.day !== dayKey()) {
        return {
            day: dayKey(),
            count: 0,
            lastRequest: 0
        };
    }

    return {
        day: raw.day,
        count: Number.isFinite(raw.count) ? raw.count : 0,
        lastRequest: Number.isFinite(raw.lastRequest)
            ? raw.lastRequest
            : 0
    };
}

function saveUsage(usage) {
    writeJSON(STORAGE_KEYS.apiUsage, usage);
}

let usage = loadUsage();

let pendingRequest = null;

let pendingController = null;
/* ---------------- AI Usage Limit ---------------- */

const AI_USAGE_LIMIT = 3;

function getAiUsageCount() {
    const count = readJSON(STORAGE_KEYS.aiUsage, 0);

    return Number.isInteger(count) && count >= 0
        ? count
        : 0;
}

function checkAiUsageLimit() {
    const count = getAiUsageCount();

    if (count >= AI_USAGE_LIMIT) {
        throw new ApiError(
            'AI_USAGE_LIMIT',
            'You have used all 3 AI requests.'
        );
    }
}

function countAiUsage() {
    const count = getAiUsageCount();

    writeJSON(STORAGE_KEYS.aiUsage, count + 1);
}
function checkRequestLimits() {
    usage = loadUsage();

    checkAiUsageLimit();

    const elapsed = Date.now() - usage.lastRequest;

    if (elapsed < API_CONFIG.cooldownMs) {
        throw new ApiError(
            'COOLDOWN',
            'Please wait before sending another request.'
        );
    }

    if (pendingRequest) {
        throw new ApiError(
            'REQUEST_PENDING',
            'Another API request is already running.'
        );
    }
}

function countRequest() {
    usage.count += 1;
    usage.lastRequest = Date.now();

    saveUsage(usage);

    countAiUsage();
}

export function getApiStatus() {
    usage = loadUsage();

    const count = getAiUsageCount();

    return {
        count,
        remaining: Math.max(0, AI_USAGE_LIMIT - count),
        limit: AI_USAGE_LIMIT,
        lastRequest: usage.lastRequest,
        pending: Boolean(pendingRequest)
    };
}

export function resetApiUsage() {
    usage = {
        day: dayKey(),
        count: 0,
        lastRequest: 0
    };

    saveUsage(usage);

    return getApiStatus();
}

/* ---------------- Response Cache ---------------- */

const responseCache = new Map();

function getCacheKey(board, symbol, difficulty, type) {
    return [
        type,
        boardToKey(board),
        symbol,
        difficulty
    ].join(':');
}

function getCachedResponse(key) {
    return responseCache.get(key) ?? null;
}

function setCachedResponse(key, value) {
    if (responseCache.has(key)) {
        responseCache.delete(key);
    }

    responseCache.set(key, value);

    while (responseCache.size > API_CONFIG.cacheLimit) {
        const oldestKey = responseCache.keys().next().value;

        responseCache.delete(oldestKey);
    }
}

/* ---------------- Response Parsing ---------------- */

function extractContent(data) {
    if (data?.ok === true && typeof data.content === 'string') {
        return data.content;
    }

    throw new ApiError(
        'API_ERROR',
        data?.error || 'The API returned an unexpected response.'
    );
}

function parseJsonContent(content) {
    const cleaned = content
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

    try {
        return JSON.parse(cleaned);
    } catch (error) {
        throw new ApiError(
            'INVALID_JSON',
            'Could not parse the AI response.'
        );
    }
}

/* ---------------- Request ---------------- */

async function sendRequest(prompt) {
    if (!API_CONFIG.token) {
        throw new ApiError(
            'TOKEN_MISSING',
            'API token is not configured.'
        );
    }

    checkRequestLimits();

    const controller = new AbortController();

    pendingController = controller;

    const timeoutId = setTimeout(() => {
        controller.abort();
    }, API_CONFIG.timeoutMs);

    pendingRequest = true;

    try {
        countRequest();

        const response = await fetch(API_CONFIG.endpoint, {
            method: 'POST',

            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_CONFIG.token}`
            },

            body: JSON.stringify({
                model_id: API_CONFIG.model,
                prompt: prompt
            }),

            signal: controller.signal
        });

        const data = await response.json();

        if (!response.ok) {
            throw new ApiError(
                'HTTP_ERROR',
                `API request failed with status ${response.status}: ${data.error || 'Unknown error'}`
            );
        }

        return extractContent(data);

    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        if (error.name === 'AbortError') {
            throw new ApiError(
                'TIMEOUT',
                'The API request timed out or was aborted.'
            );
        }

        throw new ApiError(
            'NETWORK_ERROR',
            'Could not connect to the AI service.'
        );

    } finally {
        clearTimeout(timeoutId);

        pendingRequest = null;
        pendingController = null;
    }
}

/* ---------------- AI Move ---------------- */

export async function requestAiMove({
    board,
    symbol,
    difficulty = 'hard'
}) {
    const emptyCells = getEmptyCells(board);

    if (emptyCells.length === 0) {
        throw new ApiError(
            'NO_MOVES',
            'There are no empty cells.'
        );
    }

    const cacheKey = getCacheKey(
        board,
        symbol,
        difficulty,
        'move'
    );

    const cached = getCachedResponse(cacheKey);

    if (cached !== null) {
        return cached;
    }

    const prompt = `
You are an expert Tic Tac Toe player.

Board:
${JSON.stringify(board)}

Your symbol: ${symbol}

Difficulty: ${difficulty}

Available cells:
${JSON.stringify(emptyCells)}

Choose one available cell.

Return ONLY valid JSON:
{
    "move": 0,
    "reason": "Short explanation"
}

The move must be an integer from 0 to 8
and must be one of the available cells.
`;

    const content = await sendRequest(prompt);

    const result = parseJsonContent(content);

    if (
        !Number.isInteger(result.move) ||
        !emptyCells.includes(result.move)
    ) {
        throw new ApiError(
            'INVALID_MOVE',
            'The AI selected an invalid move.'
        );
    }

    const validatedResult = {
        move: result.move,
        reason: typeof result.reason === 'string'
            ? result.reason.slice(0, 200)
            : ''
    };

    setCachedResponse(cacheKey, validatedResult);

    return validatedResult;
}

/* ---------------- Assistant ---------------- */

export async function requestAssistant({
    board,
    symbol,
    question
}) {
    if (!Array.isArray(board)) {
        throw new ApiError(
            'INVALID_BOARD',
            'Invalid game board.'
        );
    }

    const prompt = `
You are a helpful Tic Tac Toe game assistant.

Current board:
${JSON.stringify(board)}

Player symbol: ${symbol}

Player question:
${String(question ?? '').slice(0, 500)}

Explain the current position and provide useful advice.
Do not claim that a move has been played.
`;

    const content = await sendRequest(prompt);

    return content;
}

/* ---------------- Abort ---------------- */

export function abortPending() {
    if (pendingController) {
        pendingController.abort();
    }
}
