
export const SYMBOLS = Object.freeze(['X', 'O']);

export const MODES = Object.freeze([
    'ai',
    'two',
    'practice'
]);

export const DIFFICULTY_LEVELS = Object.freeze([
    'easy',
    'medium',
    'hard'
]);

export const BOARD_SIZE = 9;

export const WIN_LINES = Object.freeze([
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
]);

export function oppositeSymbol(symbol) {
    return symbol === 'X' ? 'O' : 'X';
}

export function boardToKey(board) {
    return board.map(cell => cell ?? '.').join('');
}

export function createEmptyBoard() {
    return new Array(BOARD_SIZE).fill(null);
}

export function findWinner(board) {
    for (const line of WIN_LINES) {
        const [a, b, c] = line;
        const mark = board[a];

        if (mark && mark === board[b] && mark === board[c]) {
            return {
                winner: mark,
                line: [...line]
            };
        }
    }

    return null;
}

export function isBoardFull(board) {
    return board.every(cell => cell !== null);
}

export function getEmptyCells(board) {
    const empty = [];

    for (let index = 0; index < BOARD_SIZE; index++) {
        if (board[index] === null) {
            empty.push(index);
        }
    }

    return empty;
}

export function countMarks(board) {
    let x = 0;
    let o = 0;

    for (const cell of board) {
        if (cell === 'X') x++;
        else if (cell === 'O') o++;
    }

    return { x, o };
}

export function createGameState({
    mode = 'ai',
    difficulty = 'medium',
    playerSymbol = 'X'
} = {}) {
    return {
        board: createEmptyBoard(),

        mode: MODES.includes(mode) ? mode : 'ai',

        difficulty: DIFFICULTY_LEVELS.includes(difficulty)
            ? difficulty
            : 'medium',

        playerSymbol: SYMBOLS.includes(playerSymbol)
            ? playerSymbol
            : 'X',

        currentPlayer: 'X',
        paused: false,
        status: 'playing',
        winner: null,
        winningLine: null,
        recorded: false,
        startedAt: Date.now()
    };
}

export function normalizeGameState(raw) {
    if (!raw || typeof raw !== 'object') return null;

    if (!Array.isArray(raw.board) || raw.board.length !== BOARD_SIZE) {
        return null;
    }

    const board = [];

    for (const cell of raw.board) {
        if (cell !== null && cell !== 'X' && cell !== 'O') {
            return null;
        }

        board.push(cell);
    }

    const { x, o } = countMarks(board);

    if (x !== o && x !== o + 1) {
        return null;
    }

    const win = findWinner(board);

    const status = win
        ? 'won'
        : isBoardFull(board)
            ? 'draw'
            : 'playing';

    return {
        board,

        mode: MODES.includes(raw.mode) ? raw.mode : 'ai',

        difficulty: DIFFICULTY_LEVELS.includes(raw.difficulty)
            ? raw.difficulty
            : 'medium',

        playerSymbol: SYMBOLS.includes(raw.playerSymbol)
            ? raw.playerSymbol
            : 'X',

        currentPlayer: win
            ? oppositeSymbol(win.winner)
            : x === o
                ? 'X'
                : 'O',

        paused: Boolean(raw.paused) && status === 'playing',

        status,

        winner: win ? win.winner : null,

        winningLine: win ? win.line : null,

        recorded: Boolean(raw.recorded),

        startedAt: Number.isFinite(raw.startedAt)
            ? raw.startedAt
            : Date.now()
    };
}

export class Game {
    #state;
    #listeners = new Map();
    #gameId = 1;
    #lastMove = null;
    #moves = [];

    constructor(initialState = null) {
        this.#state =
            (initialState && normalizeGameState(initialState)) ||
            createGameState();

        if (Array.isArray(initialState?.moves)) {
            this.#moves = initialState.moves
                .filter(move =>
                    move &&
                    Number.isInteger(move.index) &&
                    move.index >= 0 &&
                    move.index < BOARD_SIZE &&
                    SYMBOLS.includes(move.symbol)
                )
                .map(move => ({
                    index: move.index,
                    symbol: move.symbol
                }));
        }
    }

    get state() {
        return this.#state;
    }

    get gameId() {
        return this.#gameId;
    }

    get lastMove() {
        return this.#lastMove;
    }

    snapshot() {
        return {
            ...this.#state,

            board: [...this.#state.board],

            moves: this.#moves.map(move => ({
                index: move.index,
                symbol: move.symbol
            }))
        };
    }

    on(event, handler) {
        if (typeof handler !== 'function') return;

        if (!this.#listeners.has(event)) {
            this.#listeners.set(event, new Set());
        }

        this.#listeners.get(event).add(handler);

        return () => this.off(event, handler);
    }

    off(event, handler) {
        this.#listeners.get(event)?.delete(handler);
    }

    emit(event, payload) {
        const handlers = this.#listeners.get(event);

        if (!handlers) return;

        for (const handler of [...handlers]) {
            try {
                handler(payload);
            } catch (error) {
                console.error(`[game] ${event} listener failed`, error);
            }
        }
    }

    newGame({
        mode,
        difficulty,
        playerSymbol
    } = {}) {
        const current = this.#state;

        this.#state = createGameState({
            mode: mode ?? current.mode,
            difficulty: difficulty ?? current.difficulty,
            playerSymbol: playerSymbol ?? current.playerSymbol
        });

        this.#gameId++;
        this.#lastMove = null;
        this.#moves = [];

        this.emit('newgame', this.#state);
        this.emit('update', this.#state);
    }

    restart() {
        this.newGame();
    }

    place(index, symbol = null) {
        const state = this.#state;

        if (state.status !== 'playing' || state.paused) {
            return false;
        }

        if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= BOARD_SIZE
        ) {
            return false;
        }

        if (state.board[index] !== null) {
            return false;
        }

        const mark = symbol ?? state.currentPlayer;

        if (mark !== state.currentPlayer) {
            return false;
        }

        state.board[index] = mark;

        this.#moves.push({
            index,
            symbol: mark
        });

        const win = findWinner(state.board);

        if (win) {
            state.status = 'won';
            state.winner = win.winner;
            state.winningLine = win.line;
        } else if (isBoardFull(state.board)) {
            state.status = 'draw';
        } else {
            state.currentPlayer = oppositeSymbol(mark);
        }

        this.#lastMove = {
            index,
            symbol: mark
        };

        this.emit('move', {
            index,
            symbol: mark,
            state
        });

        this.emit('update', state);

        if (state.status !== 'playing') {
            this.emit('end', {
                status: state.status,
                winner: state.winner,
                winningLine: state.winningLine
            });
        }

        return true;
    }

    setPaused(paused) {
        const state = this.#state;

        if (state.status !== 'playing') return false;

        const next = Boolean(paused);

        if (state.paused === next) return false;

        state.paused = next;

        this.emit(next ? 'pause' : 'resume', state);
        this.emit('update', state);

        return true;
    }

    pause() {
        return this.setPaused(true);
    }

    resume() {
        return this.setPaused(false);
    }

    togglePause() {
        return this.setPaused(!this.#state.paused);
    }

    markRecorded() {
        if (!this.#state.recorded) {
            this.#state.recorded = true;
            this.emit('update', this.#state);
        }
    }
}
