
import {
    getEmptyCells,
    findWinner,
    isBoardFull,
    oppositeSymbol
} from './game.js';

export function chooseMoveEasy(board) {
    const empty = getEmptyCells(board);

    if (empty.length === 0) return null;

    const randomIndex = Math.floor(
        Math.random() * empty.length
    );

    return empty[randomIndex];
}

function findWinningMove(board, symbol) {
    const empty = getEmptyCells(board);

    for (const index of empty) {
        const copy = [...board];
        copy[index] = symbol;

        const result = findWinner(copy);

        if (result && result.winner === symbol) {
            return index;
        }
    }

    return null;
}

export function chooseMoveMedium(board, aiSymbol) {
    const playerSymbol = oppositeSymbol(aiSymbol);

    // اول تلاش برای برد
    const winningMove = findWinningMove(
        board,
        aiSymbol
    );

    if (winningMove !== null) {
        return winningMove;
    }

    // جلوگیری از برد حریف
    const blockingMove = findWinningMove(
        board,
        playerSymbol
    );

    if (blockingMove !== null) {
        return blockingMove;
    }

    // گرفتن مرکز
    if (board[4] === null) {
        return 4;
    }

    // انتخاب گوشه
    const corners = [0, 2, 6, 8].filter(
        index => board[index] === null
    );

    if (corners.length > 0 && Math.random() > 0.3) {
        return corners[
            Math.floor(Math.random() * corners.length)
        ];
    }

    return chooseMoveEasy(board);
}

function minimax(board, depth, isMaximizing, aiSymbol) {
    const playerSymbol = oppositeSymbol(aiSymbol);

    const result = findWinner(board);

    if (result) {
        if (result.winner === aiSymbol) {
            return 10 - depth;
        }

        return depth - 10;
    }

    if (isBoardFull(board)) {
        return 0;
    }

    const empty = getEmptyCells(board);

    if (isMaximizing) {
        let bestScore = -Infinity;

        for (const index of empty) {
            board[index] = aiSymbol;

            const score = minimax(
                board,
                depth + 1,
                false,
                aiSymbol
            );

            board[index] = null;

            bestScore = Math.max(bestScore, score);
        }

        return bestScore;
    }

    let bestScore = Infinity;

    for (const index of empty) {
        board[index] = playerSymbol;

        const score = minimax(
            board,
            depth + 1,
            true,
            aiSymbol
        );

        board[index] = null;

        bestScore = Math.min(bestScore, score);
    }

    return bestScore;
}

export function chooseMoveHard(board, aiSymbol) {
    const empty = getEmptyCells(board);

    if (empty.length === 0) return null;

    let bestScore = -Infinity;
    let bestMove = empty[0];

    for (const index of empty) {
        board[index] = aiSymbol;

        const score = minimax(
            board,
            0,
            false,
            aiSymbol
        );

        board[index] = null;

        if (score > bestScore) {
            bestScore = score;
            bestMove = index;
        }
    }

    return bestMove;
}

export function chooseLocalMove(
    board,
    aiSymbol,
    difficulty = 'medium'
) {
    if (difficulty === 'easy') {
        return chooseMoveEasy(board);
    }

    if (difficulty === 'hard') {
        return chooseMoveHard(board, aiSymbol);
    }

    return chooseMoveMedium(board, aiSymbol);
}

export function estimateWinProbabilityLocal(
    board,
    aiSymbol
) {
    const empty = getEmptyCells(board);

    if (empty.length === 0) {
        const result = findWinner(board);

        return result?.winner === aiSymbol ? 100 : 0;
    }

    let wins = 0;
    let losses = 0;
    let draws = 0;

    function simulate(currentBoard, currentPlayer) {
        const result = findWinner(currentBoard);

        if (result) {
            if (result.winner === aiSymbol) wins++;
            else losses++;

            return;
        }

        if (isBoardFull(currentBoard)) {
            draws++;
            return;
        }

        const available = getEmptyCells(currentBoard);

        for (const index of available) {
            currentBoard[index] = currentPlayer;

            simulate(
                currentBoard,
                oppositeSymbol(currentPlayer)
            );

            currentBoard[index] = null;
        }
    }

    const startingPlayer = board.filter(Boolean).length % 2 === 0
        ? 'X'
        : 'O';

    simulate([...board], startingPlayer);

    const total = wins + losses + draws;

    if (total === 0) return 0;

    return Math.round(
        ((wins + draws * 0.5) / total) * 100
    );
}
