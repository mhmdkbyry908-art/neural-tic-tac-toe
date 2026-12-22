# 🎮 Neural Tic Tac Toe AI

A modern, responsive Tic Tac Toe game built with Vanilla JavaScript, HTML, and CSS.

Neural Tic Tac Toe combines classic gameplay with intelligent local AI, optional AI-powered assistance, customizable themes, sound effects, and game statistics.

## 🌐 Live Demo

🎮 **[Play Neural Tic Tac Toe Online](https://mhmdkbyry908-art.github.io/neural-tic-tac-toe/)**

[View Source Code on GitHub](https://github.com/mhmdkbyry908-art/neural-tic-tac-toe)

## ✨ Features

- 🎯 Classic Tic Tac Toe gameplay
- 🤖 Multiple AI difficulty levels
- 🧠 Minimax-based local AI engine
- 🌐 Optional remote AI integration
- 💡 AI move suggestions
- 📊 Game statistics and win rate
- 🎨 Multiple visual themes
- 🔊 Synthesized sound effects
- ⌨️ Keyboard navigation and shortcuts
- 💾 LocalStorage game persistence
- 📱 Responsive interface
- ⚡ Built with Vanilla JavaScript and Vite

## 🛠️ Technologies

- HTML5
- CSS3
- JavaScript (ES Modules)
- Vite
- Web Audio API
- LocalStorage
- Fetch API

## 📂 Project Structure

```text
tic-tac-toe-ai/
│
├── index.html
├── package.json
├── package-lock.json
├── README.md
├── .gitignore
│
├── css/
│   ├── style.css
│   ├── themes.css
│   ├── animations.css
│   └── responsive.css
│
├── js/
│   ├── main.js
│   ├── game.js
│   ├── ai.js
│   ├── api.js
│   ├── storage.js
│   ├── settings.js
│   ├── sound.js
│   ├── keyboard.js
│   ├── statistics.js
│   └── demo.js
│
└── assets/
    ├── icons/
    │   └── favicon.svg
    │
    └── sounds/
```

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone YOUR_REPOSITORY_URL
```

### 2. Navigate to the project

```bash
cd tic-tac-toe-ai
```

### 3. Install dependencies

```bash
npm install
```

### 4. Start development server

```bash
npm run dev
```

### 5. Build for production

```bash
npm run build
```

## 🧠 AI Engine

The game includes multiple difficulty levels:

| Difficulty | Description |
|---|---|
| Easy | Random valid moves |
| Medium | Basic tactical decisions |
| Hard | Minimax-based strategy and optional remote AI |

The local AI engine can continue playing without an internet connection.

## 🌐 Remote AI Integration

The project supports an optional remote AI service.

Remote AI requests are handled through `js/api.js`.

**Security note:** Never expose a private API token in client-side JavaScript. A production deployment should use a secure backend or serverless proxy to protect credentials.

Without a configured remote service, local AI remains available.

## 💾 Data Persistence

The project uses browser LocalStorage to save:

- Game settings
- Statistics
- Current game state

No external database is required.

## 🎨 Customization

Players can customize the experience with:

- Different themes
- Sound settings
- Game modes
- AI difficulty
- Player symbol

## ⌨️ Keyboard Controls

| Key | Action |
|---|---|
| Arrow Keys | Navigate the board |
| Enter / Space | Select a cell |
| Escape | Close dialog or pause |
| R | Start a new game |
| P | Pause or resume |
| 1–9 | Select board cell |

## 📌 Project Goals

This project was developed to practice and demonstrate:

- Modular JavaScript architecture
- DOM manipulation
- Asynchronous JavaScript
- API integration
- Game logic and algorithms
- State management
- Responsive UI development

## 👨‍💻 Author

**Mohammad Kabiri**

Front-End Developer

- GitHub: [mhmdkbyry908-art](https://github.com/mhmdkbyry908-art)

---

⭐ If you like this project, consider giving it a star!
