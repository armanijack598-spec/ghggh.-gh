# Killer abilities patch

Per-archetype mechanics for every killer in Nightfall Trials.

## New files
- `src/game/archetypes.ts` — per-frame archetype dispatcher + shared helpers.

## Modified files
- `src/game/types.ts` — added `Hazard`, plus 11 new hunter fields (warden/stinger/rage/vanish/stalk).
- `src/game/entities.ts` — initialize the new hunter fields.
- `src/game/match.ts` — `state.hazards = []`, `terrorR` returns 0 while Shadow is vanished.
- `src/game/config.ts` — every `Archetype` gained `powerName / powerDesc / powerIco`.
- `src/game/combat.ts` — empowered-attack branches for warden/chorus/shadow; rage cooldown scaling; hollow stalk-hit consumer; warden hazard drop.
- `src/game/hunter.ts` — ravager `rageStacks` → speed & cooldown multipliers in `moveHunter` / `updateHunterPlayer`.
- `src/game/render.ts` — `drawHazards` (red dashed rings), `drawStalkAuras` (purple pulsing auras), vanish tint + countdown labels over the killer.
- `src/game/index.ts` — re-exports `./archetypes`.
- `src/components/NightfallGame.tsx` — `updateArchetype` in main loop, `initArchetypeState` on match start, archetype power card on the loadout + HUD.
- `src/styles.css` — new `#arch-power` panel + per-archetype accent theming.

## New powers
| Killer | Power |
|---|---|
| **Warden** | Judgment Charge — stacks from landed hits (max 3), next attack auto-lunges +25% range + Hindered; drops hazard ring each hit. |
| **Hollow** | Stalk Mark — survivors outside terror radius for 6s reveal through walls; hits apply Hindered 6s. |
| **Chorus** | Stinger Dash — auto-charge every 14s (max 2); spending one on a lunge = +35% range, halved cooldown. |
| **Ravager** | Rage Frenzy — landed hits stack -8% attack cooldown + +2% move speed (max 4); fades after 5s. |
| **Harvester** | (unchanged) Fragmite Shatter → Frenzy. |
| **Shadow** | Vanish — auto-gain charge every 28s; 4s after leaving chase, terror radius → 0 for 5s; next attack = super-lunge +30% range. |
