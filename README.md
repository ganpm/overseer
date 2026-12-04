# Overseer
[![Deploy](https://github.com/ganpm/overseer/actions/workflows/deploy.yml/badge.svg)](https://github.com/ganpm/overseer/actions/workflows/deploy.yml)
![React](https://img.shields.io/badge/React-22AACA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-38B2AC?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-D34516?logo=rust&logoColor=white)

An idle factory-automation game that runs in the browser. Build production chains, keep your power grid balanced, and sell what you make on a simulated commodity market. The simulation engine is written in Rust and compiled to WebAssembly. The UI is built with React.

**[▶ Play Overseer](https://ganpm.github.io/overseer/)**

## Features

- **Production:** place buildings, pick the process each one runs, and turn buildings on or off. The game warns you when a building is idle and tells you why.
- **Power:** power is shared across buildings, and efficiency drops when demand is higher than supply.
- **Production graph:** a pan-and-zoom view of how resources flow through your factory.
- **Commodity market:** every resource has a ticker, a price chart and a market saturation meter. You can sell manually or set up auto-sell rules, and the market list supports search and sort.
- **Finance and analytics:** see your balance, plus charts of throughput and power usage.
- **Quality of life:** pause and resume, plus light and dark themes.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 24
- [Rust](https://rustup.rs/) 1.96 with the WebAssembly target: `rustup target add wasm32-unknown-unknown`
- [wasm-pack](https://rustwasm.github.io/wasm-pack/)

### Run locally

```sh
npm install
npm run build:game   # compile the Rust engine to pkg/ (must run before dev or build)
npm run dev
```

Re-run `npm run build:game` every time you change the Rust code.

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build:game` | Build the Rust engine into `pkg/` with wasm-pack |
| `npm run build` | Type-check and build the site into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm run audit` | Run npm audit |

Every push to `main` builds the site and deploys it to GitHub Pages ([deploy.yml](.github/workflows/deploy.yml)).

## How it works

```
src/data/game.json ──(zod)──▶ React store ──tick──▶ Rust engine (WASM)
                                   ▲                      │
                                   └────── snapshot ◀─────┘
```

- The **engine** (`src/game/`, `src/lib.rs`) holds the full game state: production, power and the market. It is compiled to WebAssembly with `wasm-bindgen`, and `tsify` generates TypeScript types from the Rust structs.
- The **game data** (`src/data/game.json`) defines resources, processes and buildings. It is validated with `zod` (`src/schema/`) and then passed to the engine.
- The **UI** (`src/context/`) runs a single tick loop that advances the engine and reads back a snapshot for React to render.

## Project structure

```
src/
├── game/          Rust simulation engine (game, market, errors)
├── lib.rs         WASM entry point
├── data/          game.json: resources, processes, buildings
├── schema/        zod schema for the game data
├── context/       Game provider, store and tick loop
├── features/      UI by area: production, market, finance, analytics, ...
├── components/    Shared components (shadcn/ui under ui/)
├── hooks/         React hooks
└── lib/           Formatting, sorting and filtering helpers
```

## Customizing game data

All game content lives in [`src/data/game.json`](src/data/game.json):

- **resources:** each has a name and market settings (`symbol`, `basePrice`, `demand`, `recovery`, `volatility`, `spread`).
- **processes:** recipes, each with `inputs` and `outputs`.
- **buildings:** each lists the processes it can run in `processOptions`.

Edit the file and reload. Invalid data is rejected by the zod schema.

## Tech stack

|  |  |
| --- | --- |
| Frontend | [TypeScript](https://www.typescriptlang.org/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [Vite](https://vite.dev/), [shadcn/ui](https://ui.shadcn.com/), [Base UI](https://base-ui.com/), [Recharts](https://recharts.org/) |
| Game data validation | [zod](https://zod.dev/) |
| Game engine | [Rust](https://rust-lang.org/), [wasm-bindgen](https://crates.io/crates/wasm-bindgen), [serde](https://crates.io/crates/serde), [tsify](https://crates.io/crates/tsify) |