import {
    Game,
    oppositeSymbol,
    boardToKey
} from './game.js';

import {
    chooseLocalMove,
    estimateWinProbabilityLocal
} from './ai.js';

import {
    requestAiMove,
    requestAssistant,
    abortPending,
    getApiStatus,
    resetApiUsage,
    API_MODEL,
    API_LIMITS
} from './api.js';

import {
    loadGameSnapshot,
    saveGameSnapshot,
    clearGameSnapshot,
    isPersistenceAvailable
} from './storage.js';

import {
    initSettings,
    getSettings,
    updateSettings,
    cycleTheme,
    subscribeSettings,
    THEMES,
    getThemeMeta
} from './settings.js';

import {
    initSound,
    setSoundEnabled,
    playClickSound,
    playMoveSound,
    playWinSound,
    playDrawSound,
    playLoseSound
} from './sound.js';

import { initKeyboard } from './keyboard.js';

import {
    initStatistics,
    renderStatistics,
    recordWin,
    recordLoss,
    recordDraw,
    resetStatistics
} from './statistics.js';

import { createDemo } from './demo.js';

/* =========================================================
   CONFIGURATION
========================================================= */

const MODE_LABELS = {
    ai: 'vs AI',
    two: '2 Players',
    practice: 'Practice'
};

const DIFFICULTY_LABELS = {
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard'
};

/* =========================================================
   DOM ELEMENTS
========================================================= */

const $ = (selector, parent = document) => {
    if (!parent) return null;
    return parent.querySelector(selector);
};

const $$ = (selector, parent = document) => {
    if (!parent) return [];
    return Array.from(parent.querySelectorAll(selector));
};

const dom = {
    board: $('#board'),
    boardOverlay: $('#board-overlay'),
    btnOverlayResume: $('#btn-overlay-resume'),

    turnDot: $('#turn-dot'),
    turnText: $('#turn-text'),

    modeBadge: $('#mode-badge'),
    symbolBadge: $('#symbol-badge'),
    engineBadge: $('#engine-badge'),

    btnPause: $('#btn-pause'),
    btnRestart: $('#btn-restart'),
    btnNew: $('#btn-new'),

    btnSettings: $('#btn-settings'),
    btnStats: $('#btn-stats'),

    btnSound: $('#btn-sound'),
    btnTheme: $('#btn-theme'),

    newGameDialog: $('#newgame-dialog'),
    settingsDialog: $('#settings-dialog'),
    statsDialog: $('#stats-dialog'),

    newGameForm: $('#newgame-form'),

    themeOptions: $('#theme-options'),
    soundCheckbox: $('#sound-checkbox'),

    assistantPanel: $('#assistant-panel'),
    assistantOutput: $('#assistant-output'),
    assistantStatus: $('#assistant-status'),

    toastRegion: $('#toast-region'),

    statsContainer: $('.stat-grid'),

    demoContainer: $('#demo-board'),

    resultPanel: $('#result-panel'),
    resultTitle: $('#result-title'),
    resultDetail: $('#result-detail'),

    btnPlayAgain: $('#btn-play-again'),
    btnResultNew: $('#btn-result-new'),

    apiStatus: $('#api-usage-text')
};

/* =========================================================
   APPLICATION STATE
========================================================= */

const game = new Game();

let keyboardController = null;
let demo = null;

let aiRequestToken = 0;
let assistantToken = 0;

let aiController = null;

let aiBusy = false;
let assistantBusy = false;

let pendingAiMove = null;

let hintTimer = null;

let currentDialog = null;

/* =========================================================
   UTILITIES
========================================================= */

function safeText(value) {
    return String(value ?? '');
}

function isValidMove(index, board = game.state.board) {
    return (
        Number.isInteger(index) &&
        index >= 0 &&
        index < board.length &&
        board[index] === null
    );
}

function getAiSymbol(state = game.state) {
    return oppositeSymbol(state.playerSymbol);
}

function isAiTurn(state = game.state) {
    return (
        state.mode !== 'two' &&
        state.currentPlayer === getAiSymbol(state)
    );
}

function announce(message) {
    if (dom.turnText) {
        dom.turnText.textContent = message;
    }
}

function getCellLabel(index, symbol) {
    return symbol
        ? `Cell ${index + 1}, ${symbol}`
        : `Cell ${index + 1}, empty`;
}

function getBoardCopy() {
    return [...game.state.board];
}

/* =========================================================
   TOAST SYSTEM
========================================================= */

function showToast(
    message,
    tone = 'info',
    duration = 2600
) {
    if (!dom.toastRegion) return;

    const toast = document.createElement('div');

    toast.className = `toast toast-${tone}`;
    toast.setAttribute('role', 'status');

    const text = document.createElement('span');
    text.textContent = safeText(message);

    toast.appendChild(text);
    dom.toastRegion.appendChild(toast);

    window.setTimeout(() => {
        toast.classList.add('is-leaving');

        window.setTimeout(() => {
            toast.remove();
        }, 250);
    }, duration);
}

/* =========================================================
   DIALOG SYSTEM
========================================================= */

function openDialog(dialog) {
    if (!dialog) {
        console.warn('[main] Dialog element was not found.');
        return;
    }

    if (currentDialog && currentDialog !== dialog) {
        closeDialog(currentDialog);
    }

    currentDialog = dialog;

    if (typeof dialog.showModal === 'function') {
        if (!dialog.open) {
            dialog.showModal();
        }
    } else {
        dialog.setAttribute('open', '');
    }

    if (dialog === dom.newGameDialog && demo) {
        demo.start();
    }
}

function closeDialog(dialog) {
    if (!dialog) return;

    if (dialog === dom.newGameDialog && demo) {
        demo.stop();
    }

    if (
        typeof dialog.close === 'function' &&
        dialog.open
    ) {
        dialog.close();
    } else {
        dialog.removeAttribute('open');
    }

    if (currentDialog === dialog) {
        currentDialog = null;
    }
}

function closeCurrentDialog() {
    if (currentDialog) {
        closeDialog(currentDialog);
    }
}

/* =========================================================
   BOARD CREATION
========================================================= */

function createBoard() {
    if (!dom.board) {
        console.error('[main] Board element was not found.');
        return;
    }

    dom.board.textContent = '';

    dom.board.setAttribute('role', 'grid');
    dom.board.setAttribute(
        'aria-label',
        'Tic Tac Toe game board'
    );

    for (let index = 0; index < 9; index += 1) {
        const cell = document.createElement('button');

        cell.type = 'button';
        cell.className = 'cell';

        cell.dataset.index = String(index);

        cell.setAttribute('role', 'gridcell');
        cell.setAttribute(
            'aria-label',
            getCellLabel(index, null)
        );

        cell.tabIndex = index === 0 ? 0 : -1;

        const mark = document.createElement('span');

        mark.className = 'cell-mark';
        mark.setAttribute('aria-hidden', 'true');

        cell.appendChild(mark);
        dom.board.appendChild(cell);
    }
}

/* =========================================================
   BOARD RENDERING
========================================================= */

function renderBoard() {
    if (!dom.board) return;

    const state = game.state;
    const cells = $$('.cell', dom.board);

    cells.forEach((cell, index) => {
        const symbol = state.board[index];
        const mark = $('.cell-mark', cell);

        cell.classList.remove(
            'is-x',
            'is-o',
            'is-winner',
            'is-hint',
            'is-disabled'
        );

        const playerCanMove =
            state.mode === 'two' ||
            state.currentPlayer === state.playerSymbol;

        cell.disabled = Boolean(
            state.status !== 'playing' ||
            state.paused ||
            aiBusy ||
            !playerCanMove ||
            symbol !== null
        );

        if (symbol === 'X') {
            cell.classList.add('is-x');
        }

        if (symbol === 'O') {
            cell.classList.add('is-o');
        }

        if (mark) {
            mark.textContent = symbol || '';
        }

        cell.setAttribute(
            'aria-label',
            getCellLabel(index, symbol)
        );

        cell.setAttribute(
            'aria-disabled',
            String(cell.disabled)
        );
    });

    if (state.winner && state.winningLine) {
        state.winningLine.forEach((index) => {
            cells[index]?.classList.add('is-winner');
        });
    }

    renderTurn();
    renderResult();
}

/* =========================================================
   TURN DISPLAY
========================================================= */

function renderTurn() {
    const state = game.state;

    if (dom.modeBadge) {
        dom.modeBadge.textContent =
            MODE_LABELS[state.mode] || state.mode;
    }

    if (dom.symbolBadge) {
        dom.symbolBadge.textContent =
            state.mode === 'two'
                ? `Player 1: ${state.playerSymbol} · Player 2: ${getAiSymbol(state)}`
                : `You: ${state.playerSymbol} · Opponent: ${getAiSymbol(state)}`;
    }

    if (dom.engineBadge) {
        dom.engineBadge.textContent =
            state.mode === 'two'
                ? 'Local multiplayer'
                : state.difficulty === 'hard'
                    ? 'AI: GLM / Local fallback'
                    : `AI: ${DIFFICULTY_LABELS[state.difficulty]}`;
    }

    if (dom.turnDot) {
        dom.turnDot.dataset.player = state.currentPlayer;
    }

    if (state.status === 'won') {
        if (state.winner === state.playerSymbol) {
            announce('You won!');
        } else if (state.mode === 'two') {
            announce(`${state.winner} won!`);
        } else {
            announce('AI won!');
        }
    } else if (state.status === 'draw') {
        announce('Draw game');
    } else if (state.paused) {
        announce('Game paused');
    } else if (aiBusy) {
        announce('AI is thinking...');
    } else if (isAiTurn(state)) {
        announce('AI turn');
    } else {
        announce(`Your turn — ${state.currentPlayer}`);
    }

    if (dom.btnPause) {
        dom.btnPause.textContent =
            state.paused ? 'Resume' : 'Pause';

        dom.btnPause.setAttribute(
            'aria-pressed',
            String(state.paused)
        );
    }

    if (dom.boardOverlay) {
        dom.boardOverlay.hidden = !state.paused;
    }
}

/* =========================================================
   RESULT PANEL
========================================================= */

function renderResult() {
    if (!dom.resultPanel) return;

    const state = game.state;
    const finished = state.status !== 'playing';

    dom.resultPanel.hidden = !finished;

    if (!finished) return;

    if (state.status === 'draw') {
        if (dom.resultTitle) {
            dom.resultTitle.textContent = 'Draw game';
        }

        if (dom.resultDetail) {
            dom.resultDetail.textContent =
                'Nobody won this round.';
        }

        return;
    }

    if (state.winner === state.playerSymbol) {
        if (dom.resultTitle) {
            dom.resultTitle.textContent = 'You won!';
        }

        if (dom.resultDetail) {
            dom.resultDetail.textContent =
                'Congratulations! You won this round.';
        }

        return;
    }

    if (dom.resultTitle) {
        dom.resultTitle.textContent =
            state.mode === 'two'
                ? `${state.winner} won!`
                : 'AI won!';
    }

    if (dom.resultDetail) {
        dom.resultDetail.textContent =
            'Better luck next time.';
    }
}/* =========================================================
   PERSISTENCE
========================================================= */

function persistGame() {
    try {
        saveGameSnapshot(game.snapshot());
    } catch (error) {
        console.error(
            '[main] Could not save game:',
            error
        );
    }
}

function restoreGame() {
    const snapshot = loadGameSnapshot();

    if (!snapshot) return false;

    try {
        game.newGame({
            mode: snapshot.mode,
            difficulty: snapshot.difficulty,
            playerSymbol: snapshot.playerSymbol
        });

        /*
         * Rebuild the board using the saved move sequence
         * when the snapshot provides it.
         */

        if (Array.isArray(snapshot.moves)) {
            snapshot.moves.forEach((move) => {
                if (
                    move &&
                    Number.isInteger(move.index) &&
                    (move.symbol === 'X' || move.symbol === 'O') &&
                    isValidMove(move.index)
                ) {
                    game.place(move.index, move.symbol);
                }
            });
        } else if (
            Array.isArray(snapshot.board) &&
            snapshot.board.every(
                (value) =>
                    value === null ||
                    value === 'X' ||
                    value === 'O'
            )
        ) {
            /*
             * Older snapshots may not contain move history.
             * In that case we avoid reconstructing a potentially
             * incorrect turn sequence.
             */

            const hasMoves = snapshot.board.some(
                (value) => value !== null
            );

            if (hasMoves) {
                console.warn(
                    '[main] Snapshot has no move history. Starting a fresh game.'
                );

                game.newGame({
                    mode: snapshot.mode,
                    difficulty: snapshot.difficulty,
                    playerSymbol: snapshot.playerSymbol
                });
            }
        }

        if (snapshot.paused) {
            game.pause();
        }

        return true;

    } catch (error) {
        console.error(
            '[main] Could not restore game:',
            error
        );

        clearGameSnapshot();
        return false;
    }
}

/* =========================================================
   STATISTICS
========================================================= */

function updateStatistics() {
    renderStatistics(document);
}

function recordFinishedGame() {
    const state = game.state;

    if (
        state.status === 'playing' ||
        state.recorded
    ) {
        return;
    }

    if (state.status === 'draw') {
        recordDraw();
    } else if (state.winner === state.playerSymbol) {
        recordWin();
    } else {
        recordLoss();
    }

    if (typeof game.markRecorded === 'function') {
        game.markRecorded();
    }

    updateStatistics();
    persistGame();
}

function handleGameEnd() {
    const state = game.state;

    recordFinishedGame();

    if (state.status === 'draw') {
        playDrawSound();

        showToast(
            'The game ended in a draw.',
            'info'
        );

    } else if (state.winner === state.playerSymbol) {
        playWinSound();

        showToast(
            'Congratulations! You won.',
            'success'
        );

    } else {
        playLoseSound();

        showToast(
            state.mode === 'two'
                ? `${state.winner} won the game.`
                : 'The AI won this round.',
            'warn'
        );
    }
}

function afterGameChange() {
    renderBoard();
    persistGame();

    if (game.state.status !== 'playing') {
        handleGameEnd();
    }
}

/* =========================================================
   AI REQUEST VALIDATION
========================================================= */

function isCurrentAiResponse({
    token,
    expectedGameId,
    expectedBoard,
    expectedPlayer
}) {
    const state = game.state;

    return (
        token === aiRequestToken &&
        expectedGameId === game.gameId &&
        state.status === 'playing' &&
        isAiTurn(state) &&
        state.currentPlayer === expectedPlayer &&
        boardToKey(state.board) === boardToKey(expectedBoard)
    );
}

/* =========================================================
   AI REQUEST CANCELLATION
========================================================= */

function cancelAiRequest() {
    aiRequestToken += 1;   // ← توکن جدید، همه‌ی in-flight ها stale می‌شن

    if (aiController) {
        aiController.abort();
        aiController = null;
    }

    abortPending();

    aiBusy = false;         // ← این خط قبلاً بود ولی بعدش finally اجرا نشده بود
    pendingAiMove = null;
}


/* =========================================================
   AI TURN (HARDENED)
========================================================= */

async function runAiTurn() {
    const state = game.state;

    console.log('[AI] runAiTurn called', {
        status: state.status,
        paused: state.paused,
        mode: state.mode,
        difficulty: state.difficulty,
        playerSymbol: state.playerSymbol,
        currentPlayer: state.currentPlayer,
        aiBusy,
        isAiTurn: isAiTurn(state)
    });

    if (
        state.status !== 'playing' ||
        state.paused ||
        !isAiTurn(state) ||
        aiBusy
    ) {
        console.log('[AI] early exit');
        return;
    }

    const expectedGameId = game.gameId;
    const expectedBoard = [...state.board];
    const expectedPlayer = state.currentPlayer;

    const aiSymbol = getAiSymbol(state);

    const token = ++aiRequestToken;
    aiBusy = true;

    renderBoard();

    let move = null;

    try {
        /* ---------- دریافت حرکت ---------- */
        if (
            state.mode === 'ai' &&
            state.difficulty === 'hard'
        ) {
            try {
                const result = await requestAiMove({
                    board: expectedBoard,
                    symbol: aiSymbol,
                    difficulty: state.difficulty
                });

                if (
                    !isCurrentAiResponse({
                        token,
                        expectedGameId,
                        expectedBoard,
                        expectedPlayer
                    })
                ) {
                    return;
                }

                move = result?.move;

                console.log('[AI] API returned move:', move);

                if (move === null || move === undefined) {
                    console.warn(
                        '[AI] API returned no move; falling back to local.'
                    );
                    move = chooseLocalMove(
                        expectedBoard,
                        aiSymbol,
                        'hard'
                    );
                }

            } catch (error) {
                if (
                    token !== aiRequestToken ||
                    expectedGameId !== game.gameId
                ) {
                    return;
                }

                console.warn(
                    '[AI] Remote unavailable, using local engine.',
                    error
                );

                move = chooseLocalMove(
                    expectedBoard,
                    aiSymbol,
                    'hard'
                );
            }
        } else {
            move = chooseLocalMove(
                expectedBoard,
                aiSymbol,
                state.difficulty
            );

            console.log('[AI] Local engine returned:', move);
        }

        /* ---------- بررسی پاسخ ---------- */
        if (
            !isCurrentAiResponse({
                token,
                expectedGameId,
                expectedBoard,
                expectedPlayer
            })
        ) {
            console.log('[AI] stale response discarded');
            return;
        }

        /* ---------- نرمال‌سازی: رشته → عدد ---------- */
        const normalizedMove =
            typeof move === 'string' && move.trim() !== ''
                ? Number(move)
                : move;

        console.log('[AI] normalized move:', normalizedMove);

        /* ---------- Fallback نهایی ---------- */
        if (!isValidMove(normalizedMove, game.state.board)) {
            console.warn(
                '[AI] invalid move rejected:',
                normalizedMove,
                '— retrying with local hard engine'
            );

            const fallbackRaw = chooseLocalMove(
                [...game.state.board],
                aiSymbol,
                'hard'
            );

            const fallback =
                typeof fallbackRaw === 'string'
                    ? Number(fallbackRaw)
                    : fallbackRaw;

            if (!isValidMove(fallback, game.state.board)) {
                console.error(
                    '[AI] local fallback also invalid. Game stalled.'
                );
                showToast(
                    'AI could not decide a move.',
                    'warn'
                );
                return;
            }

            move = fallback;
        } else {
            move = normalizedMove;
        }

        /* ---------- Pause handling ---------- */
        if (game.state.paused) {
            pendingAiMove = move;
            console.log('[AI] move stashed during pause:', move);
            return;
        }

        /* ---------- اعمال حرکت ---------- */
        console.log('[AI] placing move:', move);

        const placed = game.place(move);

        console.log('[AI] placed?', placed);

        if (!placed) {
            console.error(
                '[AI] game.place() rejected move:',
                move
            );
            return;
        }

        playMoveSound();
        afterGameChange();

    } catch (error) {
        console.error('[AI] runAiTurn failed:', error);

        showToast(
            'The AI could not make a move. Please try again.',
            'warn'
        );

    } finally {
        if (token === aiRequestToken) {
            aiBusy = false;
            aiController = null;
        }

        renderBoard();
        renderTurn();
    }
}

/* =========================================================
   PLAYER MOVES
========================================================= */

function handlePlayerMove(index) {
    const state = game.state;

    if (
        state.status !== 'playing' ||
        state.paused ||
        aiBusy ||
        !isValidMove(index)
    ) {
        return;
    }

    if (
        state.mode !== 'two' &&
        state.currentPlayer !== state.playerSymbol
    ) {
        return;
    }

    const success = game.place(index);

    if (!success) return;

    playMoveSound();
    afterGameChange();

    if (
        game.state.status === 'playing' &&
        isAiTurn(game.state)
    ) {
        runAiTurn();
    }
}/* =========================================================
   GAME RESET
========================================================= */

function resetTransientState() {
    cancelAiRequest();

    assistantToken += 1;
    assistantBusy = false;

    if (dom.assistantStatus) {
        dom.assistantStatus.textContent = '';
    }

    if (dom.assistantOutput) {
        dom.assistantOutput.textContent = '';
    }

    clearHint();

    // 🔑 اصل مهم: بعد از abort، aiBusy هم باید پاک بشه
    aiBusy = false;
    pendingAiMove = null;
}

function startNewGame({
    mode,
    difficulty,
    playerSymbol
}) {
    resetTransientState();

    game.newGame({
        mode,
        difficulty,
        playerSymbol
    });

    updateSettings({
        mode,
        difficulty,
        playerSymbol
    });

    renderBoard();
    persistGame();

    if (dom.assistantPanel) {
        dom.assistantPanel.hidden = mode === 'two';
    }

    if (isAiTurn(game.state)) {
        runAiTurn();
    }
}

function handleRestart() {
    resetTransientState();

    game.restart();

    renderBoard();
    persistGame();

    if (isAiTurn(game.state)) {
        runAiTurn();
    }
}

/* =========================================================
   PAUSE / RESUME
========================================================= */

function handlePause() {
    if (game.state.status !== 'playing') return;

    if (game.state.paused) {
        game.resume();

        renderBoard();
        persistGame();

        if (
            pendingAiMove !== null &&
            isAiTurn(game.state)
        ) {
            const move = pendingAiMove;

            pendingAiMove = null;

            if (isValidMove(move)) {
                game.place(move);

                playMoveSound();
                afterGameChange();
            } else {
                runAiTurn();
            }
        } else if (
            isAiTurn(game.state) &&
            !aiBusy
        ) {
            runAiTurn();
        }

    } else {
        game.pause();

        renderBoard();
        persistGame();
    }
}

/* =========================================================
   NEW GAME DIALOG
========================================================= */

function getSetupFields() {
    const dialog = dom.newGameDialog;

    if (!dialog) {
        return {};
    }

    return {
        mode:
            $('input[name="mode"]:checked', dialog),

        difficulty:
            $('input[name="difficulty"]:checked', dialog),

        symbol:
            $('input[name="symbol"]:checked', dialog)
    };
}

function handleNewGameSubmit(event) {
    event?.preventDefault();

    const fields = getSetupFields();

    const mode =
        fields.mode?.value || game.state.mode;

    const difficulty =
        mode === 'two'
            ? game.state.difficulty
            : fields.difficulty?.value ||
            game.state.difficulty;

    const playerSymbol =
        fields.symbol?.value ||
        game.state.playerSymbol;

    closeDialog(dom.newGameDialog);

    startNewGame({
        mode,
        difficulty,
        playerSymbol
    });

    showToast(
        `New game started — ${MODE_LABELS[mode] || mode}`,
        'success',
        1800
    );
}

/* =========================================================
   SETTINGS
========================================================= */

function applySoundState(enabled) {
    setSoundEnabled(enabled);

    if (dom.btnSound) {
        dom.btnSound.textContent =
            enabled ? 'Sound: on' : 'Sound: off';

        dom.btnSound.setAttribute(
            'aria-pressed',
            String(enabled)
        );
    }

    if (dom.soundCheckbox) {
        dom.soundCheckbox.checked = enabled;
    }
}

function handleSoundToggle() {
    const next = !getSettings().sound;

    updateSettings({
        sound: next
    });

    applySoundState(next);

    if (next) {
        initSound();
        playClickSound();
    }
}

function updateThemeLabel() {
    if (!dom.btnTheme) return;

    const theme = getThemeMeta(
        getSettings().theme
    );

    dom.btnTheme.textContent =
        `Theme: ${theme.label}`;
}

function handleThemeCycle() {
    const settings = cycleTheme();

    updateThemeLabel();

    const theme = getThemeMeta(settings.theme);

    showToast(
        `Theme: ${theme.label}`,
        'info',
        1600
    );
} function buildThemeOptions() {
    if (!dom.themeOptions) return;

    dom.themeOptions.textContent = '';

    const currentTheme = getSettings().theme;

    for (const theme of THEMES) {
        const label = document.createElement('label');

        label.className = 'theme-choice';

        const input = document.createElement('input');

        input.type = 'radio';
        input.name = 'theme';
        input.value = theme.id;
        input.checked = theme.id === currentTheme;

        const swatch = document.createElement('span');

        swatch.className = 'theme-swatch';

        const dots = document.createElement('span');

        dots.className = 'theme-dots';

        for (const color of [
            theme.bg,
            theme.x,
            theme.o
        ]) {
            const dot = document.createElement('span');

            dot.className = 'theme-dot';
            dot.style.background = color;

            dots.appendChild(dot);
        }

        const name = document.createElement('span');

        name.className = 'theme-name';
        name.textContent = theme.label;

        swatch.appendChild(dots);

        label.append(
            input,
            swatch,
            name
        );

        input.addEventListener('change', () => {
            if (!input.checked) return;

            updateSettings({
                theme: theme.id
            });

            updateThemeLabel();
        });

        dom.themeOptions.appendChild(label);
    }
}

function applySettings() {
    const settings = getSettings();

    document.documentElement.dataset.theme =
        settings.theme;

    applySoundState(settings.sound);
    updateThemeLabel();
}

function setupSettingsEvents() {
    dom.soundCheckbox?.addEventListener(
        'change',
        () => {
            const enabled = dom.soundCheckbox.checked;

            updateSettings({
                sound: enabled
            });

            applySoundState(enabled);
        }
    );

    subscribeSettings(() => {
        applySettings();
        buildThemeOptions();
    });
}

/* =========================================================
   STATISTICS DIALOG
========================================================= */

function openStatistics() {
    updateStatistics();

    openDialog(dom.statsDialog);
}

function handleResetStatistics() {
    const confirmed = window.confirm(
        'Are you sure you want to reset all statistics?'
    );

    if (!confirmed) return;

    resetStatistics();

    updateStatistics();

    showToast(
        'Statistics have been reset.',
        'success'
    );
}

/* =========================================================
   ASSISTANT OUTPUT
========================================================= */

function clearAssistantOutput() {
    if (dom.assistantOutput) {
        dom.assistantOutput.textContent = '';
    }
}

function setAssistantStatus(message) {
    if (dom.assistantStatus) {
        dom.assistantStatus.textContent = message;
    }
}

function appendAssistantBlock({
    title,
    body,
    note,
    tone = 'info'
}) {
    if (!dom.assistantOutput) return null;

    const block = document.createElement('article');

    block.className = `assistant-block assistant-${tone}`;

    const titleElement = document.createElement('h3');

    titleElement.textContent = safeText(title);

    const bodyElement = document.createElement('p');

    bodyElement.textContent = safeText(body);

    block.append(
        titleElement,
        bodyElement
    );

    if (note) {
        const noteElement = document.createElement('p');

        noteElement.className = 'assist-note';
        noteElement.textContent = safeText(note);

        block.appendChild(noteElement);
    }

    dom.assistantOutput.appendChild(block);

    return block;
}

/* =========================================================
   ASSISTANT HINTS
========================================================= */

function clearHint() {
    if (hintTimer !== null) {
        window.clearTimeout(hintTimer);
        hintTimer = null;
    }

    if (dom.board) {
        $$('.cell', dom.board).forEach((cell) => {
            cell.classList.remove('is-hint');
        });
    }
}

function highlightSuggestion(index) {
    clearHint();

    if (!Number.isInteger(index)) return;

    const cell = $(
        `.cell[data-index="${index}"]`,
        dom.board
    );

    if (!cell) return;

    cell.classList.add('is-hint');

    hintTimer = window.setTimeout(
        clearHint,
        4000
    );
}

/* =========================================================
   ASSISTANT RESPONSE PARSER
========================================================= */

function parseAssistantJson(content) {
    if (typeof content !== 'string') {
        return null;
    }

    try {
        return JSON.parse(content);
    } catch {
        const match = content.match(/\{[\s\S]*\}/);

        if (!match) return null;

        try {
            return JSON.parse(match[0]);
        } catch {
            return null;
        }
    }
}

/* =========================================================
   ASSISTANT RESULT RENDERING
========================================================= */

function renderAssistantResult(task, result, board) {
    clearAssistantOutput();

    if (task === 'suggest') {
        const move = Number(result?.move);

        if (!isValidMove(move, board)) {
            throw new Error(
                'The assistant returned an invalid move.'
            );
        }

        appendAssistantBlock({
            title: `Suggested move: cell ${move + 1}`,
            body: result.reason ||
                'The model suggested this position.',
            note:
                `Generated by ${API_MODEL}. Suggestion only — nothing is played automatically.`
        });

        highlightSuggestion(move);

        return;
    }

    if (task === 'explain') {
        appendAssistantBlock({
            title: 'Position summary',
            body:
                result.summary ||
                result.explanation ||
                'No summary was returned.'
        });

        if (result.threats) {
            appendAssistantBlock({
                title: 'Threats',
                body: result.threats
            });
        }

        if (result.recommendation) {
            appendAssistantBlock({
                title: 'Recommendation',
                body: result.recommendation
            });
        }

        return;
    }

    const probability = Number(result.probability);

    if (!Number.isFinite(probability)) {
        throw new Error(
            'The assistant returned an invalid probability.'
        );
    }

    if (probability < 0 || probability > 100) {
        throw new Error(
            'The assistant returned an out-of-range probability.'
        );
    }

    const formattedProbability = Math.round(probability);

    appendAssistantBlock({
        title:
            `Estimated win probability: ${formattedProbability}%`,

        body:
            result.explanation ||
            'The model did not include an explanation.',

        note:
            `Model estimate — not a guaranteed outcome. Generated by ${API_MODEL}.`
    });
}

/* =========================================================
   LOCAL ASSISTANT FALLBACK
========================================================= */

function renderAssistantFallback(
    task,
    error,
    context
) {
    const reason =
        error?.message || 'Unknown API error';

    clearAssistantOutput();

    if (task === 'suggest') {
        const move = chooseLocalMove(
            context.board,
            context.humanSymbol,
            'hard'
        );

        if (isValidMove(move, context.board)) {
            appendAssistantBlock({
                title: `Local suggestion: cell ${move + 1}`,

                body:
                    `The API is unavailable (${reason}). This suggestion was calculated by the built-in local engine, not the AI model.`,

                note: 'Local result',
                tone: 'warn'
            });

            highlightSuggestion(move);
        }

        return;
    }

    if (task === 'probability') {
        const estimate = estimateWinProbabilityLocal(
            context.board,
            context.humanSymbol
        );

        appendAssistantBlock({
            title:
                `Local estimate: ${Math.round(estimate)}%`,

            body:
                `The API is unavailable (${reason}). This is a local engine estimate, not a guaranteed prediction.`,

            tone: 'warn'
        });

        return;
    }

    appendAssistantBlock({
        title: 'AI explanation unavailable',

        body:
            `The AI model could not be reached (${reason}). No model analysis is shown.`,

        tone: 'warn'
    });
}/* =========================================================
   ASSISTANT TASK
========================================================= */

async function runAssistantTask(task) {
    if (assistantBusy) return;

    const state = game.state;

    if (state.mode === 'two') {
        showToast(
            'The assistant is available in AI and Practice modes.',
            'warn'
        );

        return;
    }

    if (
        state.status !== 'playing' ||
        state.paused
    ) {
        clearAssistantOutput();

        appendAssistantBlock({
            title: 'Game not active',

            body:
                'Resume or start a game before asking the assistant.',

            tone: 'warn'
        });

        return;
    }

    assistantBusy = true;

    const token = ++assistantToken;
    const expectedGameId = game.gameId;

    const boardCopy = [...state.board];

    const humanSymbol = state.playerSymbol;
    const aiSymbol = oppositeSymbol(humanSymbol);

    const nextPlayer = state.currentPlayer;

    setAssistantStatus(
        'Contacting the AI model…'
    );

    clearAssistantOutput();

    appendAssistantBlock({
        title: 'Thinking',

        body:
            'Waiting for the model to respond. You requested this analysis explicitly.',

        note:
            'No other request is sent automatically.'
    });

    const taskInstructions = {
        suggest:
            'Find the best move for the human player. Return JSON only: {"move":0,"reason":"short explanation"}. The move must be an empty cell index from 0 to 8.',

        explain:
            'Explain the current board position. Return JSON only: {"summary":"...","threats":"...","recommendation":"..."}.',

        probability:
            'Estimate the human player win probability. Return JSON only: {"probability":50,"explanation":"..."}. Probability must be a number from 0 to 100.'
    };

    const question = `
Task: ${task}

${taskInstructions[task]}

Board:
${JSON.stringify(boardCopy)}

Human symbol: ${humanSymbol}
Opponent symbol: ${aiSymbol}
Next player: ${nextPlayer}

Do not make a move.
Do not claim that a move has been played.
Return only valid JSON.
`;

    try {
        const content = await requestAssistant({
            board: boardCopy,
            symbol: humanSymbol,
            question
        });

        if (
            token !== assistantToken ||
            expectedGameId !== game.gameId
        ) {
            return;
        }

        if (
            boardToKey(game.state.board) !==
            boardToKey(boardCopy)
        ) {
            clearAssistantOutput();

            appendAssistantBlock({
                title: 'Result discarded',

                body:
                    'The board changed while the model was responding, so the analysis no longer matches the game.',

                tone: 'warn'
            });

            return;
        }

        const result = parseAssistantJson(content);

        if (!result) {
            throw new Error(
                'The API response was not valid JSON.'
            );
        }

        renderAssistantResult(
            task,
            result,
            boardCopy
        );

    } catch (error) {
        if (
            token !== assistantToken ||
            expectedGameId !== game.gameId
        ) {
            return;
        }

        if (
            boardToKey(game.state.board) !==
            boardToKey(boardCopy)
        ) {
            clearAssistantOutput();

            appendAssistantBlock({
                title: 'Result discarded',

                body:
                    'The board changed while the model was responding.',

                tone: 'warn'
            });

            return;
        }

        renderAssistantFallback(
            task,
            error,
            {
                board: boardCopy,
                humanSymbol,
                aiSymbol,
                nextPlayer
            }
        );

    } finally {
        if (token === assistantToken) {
            assistantBusy = false;

            setAssistantStatus('');

            renderBoard();
        }
    }
}

function requestAssistantTask(task) {
    runAssistantTask(task).catch((error) => {
        console.error(
            '[main] Assistant request failed:',
            error
        );
    });
}

/* =========================================================
   API STATUS
========================================================= */

function renderApiStatus() {
    const status = getApiStatus();

    if (!dom.apiStatus) return;

    dom.apiStatus.textContent =
        `API requests today: ${status.count}/${API_LIMITS.maxRequestsPerDay}`;
}

/* =========================================================
   KEYBOARD
========================================================= */

function setupKeyboard() {
    if (!dom.board) return;

    keyboardController = initKeyboard({
        boardElement: dom.board,

        onSelect(index) {
            handlePlayerMove(index);
        },

        onEscape() {
            if (currentDialog) {
                closeCurrentDialog();
            } else {
                handlePause();
            }
        },

        onNewGame() {
            openDialog(dom.newGameDialog);
        },

        onPause() {
            handlePause();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (
            event.key >= '1' &&
            event.key <= '9' &&
            !event.ctrlKey &&
            !event.altKey &&
            !event.metaKey
        ) {
            const target = event.target;

            if (
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target instanceof HTMLSelectElement ||
                target?.isContentEditable
            ) {
                return;
            }

            if (currentDialog) return;

            handlePlayerMove(
                Number(event.key) - 1
            );
        }
    });
}

/* =========================================================
   BOARD EVENTS
========================================================= */

function setupBoardEvents() {
    if (!dom.board) return;

    dom.board.addEventListener('click', (event) => {
        const cell = event.target.closest('.cell');

        if (
            !cell ||
            !dom.board.contains(cell)
        ) {
            return;
        }

        const index = Number(cell.dataset.index);

        handlePlayerMove(index);
    });
}

/* =========================================================
   BUTTON EVENTS
========================================================= */

function setupButtonEvents() {
    dom.btnPause?.addEventListener(
        'click',
        handlePause
    );

    dom.btnOverlayResume?.addEventListener(
        'click',
        handlePause
    );

    dom.btnRestart?.addEventListener(
        'click',
        handleRestart
    );

    dom.btnNew?.addEventListener('click', () => {
        openDialog(dom.newGameDialog);
    });

    dom.btnSettings?.addEventListener('click', () => {
        buildThemeOptions();

        renderApiStatus();

        openDialog(dom.settingsDialog);
    });

    dom.btnStats?.addEventListener(
        'click',
        openStatistics
    );

    dom.btnSound?.addEventListener(
        'click',
        handleSoundToggle
    );

    dom.btnTheme?.addEventListener(
        'click',
        handleThemeCycle
    );

    /* New game dialog */

    $('#btn-cancel-newgame')?.addEventListener(
        'click',
        () => closeDialog(dom.newGameDialog)
    );

    /* Settings dialog */

    $('#btn-close-settings')?.addEventListener(
        'click',
        () => closeDialog(dom.settingsDialog)
    );

    /* Statistics dialog */

    $('#btn-close-stats')?.addEventListener(
        'click',
        () => closeDialog(dom.statsDialog)
    );

    /* Reset statistics */

    $('#btn-reset-stats')?.addEventListener(
        'click',
        handleResetStatistics
    );

    /* Assistant */

    $('#btn-suggest')?.addEventListener(
        'click',
        () => requestAssistantTask('suggest')
    );

    $('#btn-explain')?.addEventListener(
        'click',
        () => requestAssistantTask('explain')
    );

    $('#btn-probability')?.addEventListener(
        'click',
        () => requestAssistantTask('probability')
    );

    /* Reset API counter */

    $('#btn-reset-api')?.addEventListener(
        'click',
        () => {
            resetApiUsage();

            renderApiStatus();

            showToast(
                'API usage counter reset.',
                'info'
            );
        }
    );

    /* Result buttons */

    dom.btnPlayAgain?.addEventListener(
        'click',
        handleRestart
    );

    dom.btnResultNew?.addEventListener(
        'click',
        () => openDialog(dom.newGameDialog)
    );
}

/* =========================================================
   DIALOG EVENTS
========================================================= */

function setupDialogEvents() {
    dom.newGameForm?.addEventListener(
        'submit',
        handleNewGameSubmit
    );

    [
        dom.newGameDialog,
        dom.settingsDialog,
        dom.statsDialog
    ].forEach((dialog) => {
        if (!dialog) return;

        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) {
                closeDialog(dialog);
            }
        });

        dialog.addEventListener('close', () => {
            if (currentDialog === dialog) {
                currentDialog = null;
            }

            if (
                dialog === dom.newGameDialog &&
                demo
            ) {
                demo.stop();
            }
        });
    });
}

/* =========================================================
   INITIALIZATION
========================================================= */

function initializeApplication() {
    console.info(
        '[main] Initializing Neural Tic Tac Toe...'
    );

    initSettings();
    initStatistics();

    createBoard();

    demo = createDemo({
        container: dom.demoContainer
    });

    applySettings();

    const restored = restoreGame();

    if (!restored) {
        const settings = getSettings();

        game.newGame({
            mode: settings.mode || 'ai',
            difficulty: settings.difficulty || 'medium',
            playerSymbol: settings.playerSymbol || 'X'
        });
    }

    if (dom.assistantPanel) {
        dom.assistantPanel.hidden =
            game.state.mode === 'two';
    }

    renderBoard();

    updateStatistics();
    renderApiStatus();

    setupBoardEvents();
    setupButtonEvents();
    setupDialogEvents();
    setupSettingsEvents();
    setupKeyboard();

    if (game.state.status !== 'playing') {
        recordFinishedGame();
    }

    if (
        game.state.status === 'playing' &&
        !game.state.paused &&
        isAiTurn(game.state)
    ) {
        runAiTurn();
    }

    if (!isPersistenceAvailable()) {
        showToast(
            'Browser storage is unavailable. Your game may not be saved.',
            'warn',
            4000
        );
    }

    console.info(
        '[main] Neural Tic Tac Toe initialized successfully.'
    );
}

initializeApplication();