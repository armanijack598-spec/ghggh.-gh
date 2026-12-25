# Nightfall — Killer Testing Ground

This repository is an **independent experimental sandbox** for Nightfall killer archetypes. It is not connected to the main Nightfall game and changes here do not modify the production repository.

## Run locally

- Install Node.js 20 or newer.
- Run `npm install`.
- Run `npm run dev`.
- Open the local URL printed by Vite.

For a production build, run `npm run build`. Run `npm test` to type-check and execute the six-killer power regression suite.

## Current test harness

- Six selectable killer archetypes: Warden, Hollow, Chorus, Ravager, Harvester, and Shadow.
- Fixed, hand-authored 2D test arena with walls and line-of-sight checks.
- Four survivor dummies with evading and stationary behavior modes.
- Attack arcs, hit states, power charges, cooldowns, duration meters, and a combat event log.
- Keyboard movement (WASD or arrow keys), pointer aim, click for basic attack, and Space / Lunge button for lunges.
- Mobile directional controls, touch attack buttons, camera follow, pause/resume, and session reset.

## Automated regression coverage

The deployment workflow runs `npm test` and `npm run build` before publishing. The power tests cover:

- Warden: three-hit charge, extended lunge, charge consumption, hazard, and cooldown.
- Hollow: configured terror-radius boundary, six-second mark, mark consumption, and hinder.
- Chorus: fourteen-second charge cycle, charge cap, extended dash, and recovery.
- Ravager: hit stacks, movement bonus, and stack decay.
- Harvester: four-pickup frenzy, duration, and movement bonus.
- Shadow: charge, quiet-time vanish, empowered lunge, and cooldown.
- Shared checks: stationary dummy mode and wall-blocked line of sight.

These automated checks are regression coverage, not a substitute for hands-on desktop and mobile playtesting.

## Important scope note

The uploaded source originally contained a partial extracted game tree, not the complete application. The original files remain under `nightfall-s-embrace-killer-powers/` as a reference snapshot. The root app is a restored, self-contained testing harness that exercises the six killer power concepts in an isolated simulation. It is not yet a full recreation of every original Nightfall Trials system (survivor perks, hooks, gates, items, and complete match flow).

## Project boundary

Do not import this repository into the main Nightfall project. When a killer power is validated here, port the approved mechanic deliberately into the main game's own architecture.
