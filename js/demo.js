
import { findWinner } from './game.js';

const SEQUENCES = Object.freeze([
    Object.freeze([0, 4, 1, 8, 2]),
    Object.freeze([4, 0, 8, 1, 6, 2])
]);

const CELL_COUNT = 9;
const STEP_MS = 520;
const HOLD_MS = 1500;
const GAP_MS = 700;

export function createDemo({ container } = {}) {
    if (!container) {
        return {
            start() {},
            stop() {},
            isRunning: () => false
        };
    }

    const reducedMotion = Boolean(
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );

    const cells = [];
    let timerId = null;
    let sequenceIndex = 0;
    let moveIndex = 0;
    let running = false;

    function buildCells() {
        if (cells.length === CELL_COUNT) return;

        container.textContent = '';

        for (let index = 0; index < CELL_COUNT; index += 1) {
            const cell = document.createElement('div');

            cell.className = 'demo-cell';
            cell.setAttribute('aria-hidden', 'true');

            container.appendChild(cell);
            cells.push(cell);
        }
    }

    function resetCells() {
        for (const cell of cells) {
            cell.textContent = '';
            cell.className = 'demo-cell';
        }
    }

    function boardFromSequence(sequence) {
        const board = new Array(CELL_COUNT).fill(null);

        sequence.forEach((cellIndex, order) => {
            board[cellIndex] = order % 2 === 0 ? 'X' : 'O';
        });

        return board;
    }

    function renderStatic() {
        const sequence = SEQUENCES[0];

        resetCells();

        sequence.forEach((cellIndex, order) => {
            const symbol = order % 2 === 0 ? 'X' : 'O';

            cells[cellIndex].textContent = symbol;
            cells[cellIndex].className = `demo-cell is-${symbol.toLowerCase()}`;
        });

        const winner = findWinner(boardFromSequence(sequence));

        if (winner?.line) {
            winner.line.forEach((cellIndex) => {
                cells[cellIndex].classList.add('is-win');
            });
        }
    }

    function schedule(delay, callback) {
        timerId = window.setTimeout(callback, delay);
    }

    function step() {
        if (!running) return;

        const sequence = SEQUENCES[
            sequenceIndex % SEQUENCES.length
        ];

        if (moveIndex < sequence.length) {
            const cellIndex = sequence[moveIndex];
            const symbol = moveIndex % 2 === 0 ? 'X' : 'O';

            cells[cellIndex].textContent = symbol;
            cells[cellIndex].className =
                `demo-cell is-${symbol.toLowerCase()}`;

            moveIndex += 1;

            schedule(STEP_MS, step);
            return;
        }

        const winner = findWinner(boardFromSequence(sequence));

        if (winner?.line) {
            winner.line.forEach((cellIndex) => {
                cells[cellIndex].classList.add('is-win');
            });
        }

        schedule(HOLD_MS, () => {
            if (!running) return;

            resetCells();

            sequenceIndex += 1;
            moveIndex = 0;

            schedule(GAP_MS, step);
        });
    }

    function start() {
        buildCells();

        if (reducedMotion) {
            renderStatic();
            return;
        }

        if (running) return;

        running = true;
        sequenceIndex = 0;
        moveIndex = 0;

        resetCells();
        step();
    }

    function stop() {
        running = false;

        if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
        }
    }

    buildCells();

    return {
        start,
        stop,
        isRunning: () => running
    };
}
