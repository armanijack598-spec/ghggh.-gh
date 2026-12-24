# Nightfall — Killer Testing Ground

This repository is an **independent experimental sandbox** for Nightfall killer archetypes. It is not connected to the main Nightfall game and changes here do not modify the production repository.

## Run locally

- Install Node.js 20 or newer.
- Run `npm install`.
- Run `npm run dev`.
- Open the local URL printed by Vite.

For a production build, run `npm run build`.

## Current test harness

- Six selectable killer archetypes: Warden, Hollow, Chorus, Ravager, Harvester, and Shadow.
- Fixed, hand-authored 2D test arena. No procedural map generation.
- Four moving survivor dummies, walls, line-of-sight checks, attack arcs, hit states, power timers, and combat event log.
- Keyboard movement (WASD or arrow keys), pointer aim, click for basic attack, and Space / Lunge button for lunges.
- Mobile directional controls are included.

## Important scope note

The uploaded source originally contained a partial extracted game tree, not the complete application. The original files remain under `nightfall-s-embrace-killer-powers/` as a reference snapshot. The root app is a restored, self-contained testing harness that exercises the six killer power concepts in an isolated simulation. It is not yet a full recreation of every original Nightfall Trials system (survivor perks, hooks, gates, items, and complete match flow).

## Project boundary

Do not import this repository into the main Nightfall project. When a killer power is validated here, port the approved mechanic deliberately into the main game's own architecture.
