
const BOARD_SIZE = 3;

const KEY_DIRECTIONS = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1]
};

function getCells(boardElement) {
    if (!boardElement) return [];

    return Array.from(
        boardElement.querySelectorAll(
            '[data-cell], .cell, [role="gridcell"]'
        )
    );
}

function getCellIndex(cell) {
    if (!cell) return -1;

    const index = Number(cell.dataset.index);

    if (Number.isInteger(index)) {
        return index;
    }

    return getCells(cell.closest('[role="grid"]') || cell.parentElement)
        .indexOf(cell);
}

function focusCell(cells, index) {
    if (!cells.length) return;

    const safeIndex = Math.max(
        0,
        Math.min(cells.length - 1, index)
    );

    cells.forEach((cell, cellIndex) => {
        cell.tabIndex = cellIndex === safeIndex ? 0 : -1;
    });

    cells[safeIndex].focus();
}

function getNextIndex(currentIndex, key, size = BOARD_SIZE) {
    const row = Math.floor(currentIndex / size);
    const column = currentIndex % size;

    const [rowChange, columnChange] = KEY_DIRECTIONS[key];

    const nextRow = Math.max(
        0,
        Math.min(size - 1, row + rowChange)
    );

    const nextColumn = Math.max(
        0,
        Math.min(size - 1, column + columnChange)
    );

    return nextRow * size + nextColumn;
}

export function initKeyboard({
    boardElement,
    onSelect = null,
    onEscape = null,
    onNewGame = null,
    onPause = null
} = {}) {
    if (!boardElement) {
        return {
            destroy() {}
        };
    }

    const handleKeyDown = (event) => {
        const cells = getCells(boardElement);

        if (!cells.length) return;

        const activeIndex = cells.indexOf(
            document.activeElement
        );

        if (KEY_DIRECTIONS[event.key]) {
            event.preventDefault();

            const currentIndex =
                activeIndex >= 0 ? activeIndex : 0;

            const nextIndex = getNextIndex(
                currentIndex,
                event.key
            );

            focusCell(cells, nextIndex);
            return;
        }

        if (
            event.key === 'Enter' ||
            event.key === ' '
        ) {
            if (activeIndex >= 0) {
                event.preventDefault();

                onSelect?.(activeIndex, cells[activeIndex]);
            }

            return;
        }

        if (event.key === 'Escape') {
            onEscape?.(event);
            return;
        }

        if (
            event.key.toLowerCase() === 'r' &&
            !event.ctrlKey &&
            !event.altKey &&
            !event.metaKey
        ) {
            onNewGame?.(event);
            return;
        }

        if (event.key.toLowerCase() === 'p') {
            onPause?.(event);
        }
    };

    boardElement.addEventListener(
        'keydown',
        handleKeyDown
    );

    const cells = getCells(boardElement);

    cells.forEach((cell, index) => {
        cell.tabIndex = index === 0 ? 0 : -1;
    });

    return {
        destroy() {
            boardElement.removeEventListener(
                'keydown',
                handleKeyDown
            );
        }
    };
}

export function getKeyboardHelp() {
    return [
        {
            key: 'Arrow Keys',
            description: 'Move between cells'
        },
        {
            key: 'Enter / Space',
            description: 'Select a cell'
        },
        {
            key: 'Escape',
            description: 'Close current dialog'
        },
        {
            key: 'R',
            description: 'Start a new game'
        },
        {
            key: 'P',
            description: 'Pause or resume'
        }
    ];
}
