# Resonance Garden

An original WebGL arcade game built with Three.js and Vite.

You pilot a small light-form through a drifting garden, collect signal sparks, and awaken bloom nodes by holding resonance near them. Static storms split and hunt you as the garden grows louder.

## Features

- Original 3D arcade loop with bloom objectives, collectible sparks, static storms, combo scoring, and local best score.
- Shader-driven resonance floor, additive light trails, responsive HUD, and animated bloom/storm entities.
- Keyboard, mouse, and touch controls, plus an on-screen resonance button for mobile play.
- GitHub Pages workflow included for web deployment.

## Controls

- `WASD` or arrow keys: move
- `Space`: hold resonance
- `P`: pause
- `R`: restart
- Mouse or touch: drag to steer, release to stop
- On-screen `Resonate` button: hold to resonate on touch devices

## Run Locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The project is intentionally small and reproducible: the required web/game dependency set is saved in `package.json`.

## Deployment

This repo includes a GitHub Pages workflow. After GitHub Pages is enabled for Actions, pushes to `main` build and publish the game from `dist`.
