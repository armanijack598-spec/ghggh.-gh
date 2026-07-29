// Per-archetype match logic. Each killer has a unique active or passive
// power surfaced as a hookable per-frame update. Combat, movement and HUD
// modules consult these fields via the helpers exported here.

import type { GameState, Hazard, Survivor } from "./types";
import { cfg, dist, ATTACK_R, LUNGE_R } from "./config";
import { terrorR, logline } from "./match";
import { addEffect, hasStatus } from "./fragmites";

/** Cooldown (seconds) before each Stinger Dash charge for The Chorus. */
export const CHORUS_CHARGE_TIME = 14;
/** Maximum simultaneous Stinger charges for The Chorus. */
export const CHORUS_MAX_CHARGES = 2;
/** Cooldown (seconds) before each Vanish charge for The Shadow. */
export const SHADOW_CHARGE_TIME = 28;
/** Seconds a Vanish charge must wait after a chase ends before auto-activating. */
export const SHADOW_QUIET_TIME = 4;
/** Seconds the Vanish state stays active once triggered. */
export const SHADOW_VANISH_DUR = 5;
/** Seconds the Warden must go without a landed hit before stacks start decaying. */
export const WARDEN_DECAY_TIME = 8;
/** Seconds the Ravager must go without a landed hit before Rage stacks start fading. */
export const RAVAGER_DECAY_TIME = 5;
/** Seconds a Survivor must stay out of the Hunter terror radius to become Stalked. */
export const HOLLOW_STALK_TIME = 6;

/** Active hazard radius (px) left by Warden's Judgment Charge. */
export const WARDEN_ZONE_R = 70;
/** Active hazard duration (s). */
export const WARDEN_ZONE_DUR = 4;
/** Damage per second a Survivor takes while inside the Warden zone. */
export const WARDEN_ZONE_DPS = 0.04;

/**
 * Returns the current Rage speed & cooldown multipliers for the Ravager
 * based on its stack count. Callers (movement, attack) read both.
 */
export function ravagerRageMul(hunter: GameState["hunter"]): { speed: number; cd: number } {
  if (hunter.rageStacks <= 0) return { speed: 1, cd: 1 };
  const stacks = Math.min(4, hunter.rageStacks);
  return { speed: 1 + 0.02 * stacks, cd: Math.max(0.55, 1 - 0.08 * stacks) };
}

/** Effective lunge range for the Chorus (gains 35% when spending a Stinger charge). */
export function chorusLungeRange(stingerCharges: number): number {
  return stingerCharges > 0 ? LUNGE_R * 1.35 : LUNGE_R;
}

/** Whether the Shadow's next attack should auto-lunge and how much range it gains. */
export function shadowEmpowerLunge(state: GameState): { empower: boolean; rangeMul: number } {
  return state.hunter.vanishEmpowered > 0
    ? { empower: true, rangeMul: 1.3 }
    : { empower: false, rangeMul: 1 };
}

/** Returns true if Warden has fully charged Judgment (so the next attack is empowered). */
export function wardenCharged(hunter: GameState["hunter"]): boolean {
  return (hunter.wardenStacks || 0) >= 3;
}

/**
 * Spawns a Warden Judgment hazard at the given position. Hooks into
 * combat.ts so each landed hit leaves a zone behind.
 */
export function spawnWardenHazard(state: GameState, x: number, y: number, scale: number): void {
  if (!state.hazards) state.hazards = [];
  state.hazards.push({
    x,
    y,
    r: WARDEN_ZONE_R * scale,
    life: WARDEN_ZONE_DUR,
    max: WARDEN_ZONE_DUR,
    src: "warden",
  });
}

// ─── Per-archetype per-frame updates ─────────────────────────────────────────

/** Warden: tick Judgment stack decay outside combat. */
function updateWarden(state: GameState, dt: number): void {
  const hunter = state.hunter;
  if (hunter.wardenStacks > 0) {
    hunter.wardenDecayT -= dt;
    if (hunter.wardenDecayT <= 0) {
      hunter.wardenStacks = Math.max(0, hunter.wardenStacks - 1);
      hunter.wardenDecayT = WARDEN_DECAY_TIME / 3;
    }
  } else {
    hunter.wardenDecayT = 0;
  }
  // Tick hazards
  if (state.hazards) {
    for (const hz of state.hazards) if (hz.src === "warden") hz.life -= dt;
    state.hazards = state.hazards.filter((hz) => hz.life > 0);
    // Damage survivors standing in a Warden zone
    for (const surv of state.survivors) {
      if (surv.state === "dead" || surv.state === "escaped") continue;
      for (const hz of state.hazards) {
        if (hz.src !== "warden") continue;
        if (dist(surv, hz) < hz.r + surv.r) {
          addEffect(surv, "hindered", 0.4);
          // Bleed inflicted as low-grade chip damage via deepWound accumulator.
          surv.deepWound = (surv.deepWound || 0) + WARDEN_ZONE_DPS * dt;
          if (surv.deepWound >= 1) {
            surv.deepWound -= 1;
            if (surv.state === "healthy") surv.state = "injured";
          }
        }
      }
    }
  }
}

/** Hollow: track per-survivor unseen time, mark Stalked and reveal through walls. */
function updateHollow(state: GameState, dt: number): void {
  const hunter = state.hunter;
  const tr = terrorR(state);
  const revealR = Math.max(60, tr * state.revealMul);
  if (!hunter.stalkReveal) hunter.stalkReveal = [];
  if (!hunter.stalkT) hunter.stalkT = state.survivors.map(() => 0);

  // Make sure arrays match survivor count (in case of late additions).
  while (hunter.stalkT.length < state.survivors.length) hunter.stalkT.push(0);
  while (hunter.stalkReveal.length < state.survivors.length) hunter.stalkReveal.push(0);

  for (let i = 0; i < state.survivors.length; i++) {
    const surv = state.survivors[i];
    const dead = surv.state === "dead" || surv.state === "escaped" || surv.state === "shackled";
    if (dead) {
      hunter.stalkT[i] = 0;
      hunter.stalkReveal[i] = 0;
      continue;
    }
    const distance = dist(surv, hunter);
    const outOfRadius = distance > revealR;
    if (!outOfRadius) {
      // Reset stalk timer & reveal while inside terror radius.
      hunter.stalkT[i] = Math.max(0, hunter.stalkT[i] - dt * 2);
      if (hunter.stalkT[i] < HOLLOW_STALK_TIME * 0.5) hunter.stalkReveal[i] = 0;
      continue;
    }
    // Outside terror radius → accumulate.
    hunter.stalkT[i] = Math.min(HOLLOW_STALK_TIME * 2, hunter.stalkT[i] + dt);
    if (hunter.stalkT[i] >= HOLLOW_STALK_TIME) hunter.stalkReveal[i] = 1;
  }
}

/**
 * Consume a Stalk mark when The Hollow lands a basic attack. Survivors lose
 * the mark and receive Hindered for 6s.
 */
export function applyHollowStalkHit(state: GameState, target: Survivor): void {
  if (!state.hunter.stalkReveal) state.hunter.stalkReveal = [];
  state.hunter.stalkReveal[target.id] = 0;
  state.hunter.stalkT[target.id] = Math.max(
    0,
    (state.hunter.stalkT[target.id] || 0) - HOLLOW_STALK_TIME * 0.6,
  );
  addEffect(target, "hindered", 6);
  logline(state, "STALK MARK — " + target.name + " hindered");
}

/** Returns true if the supplied survivor id is currently Stalked. */
export function isStalked(state: GameState, id: number): boolean {
  return (state.hunter.stalkReveal || [])[id] === 1;
}

/** Chorus: auto-charge Stinger Dash over time. */
function updateChorus(state: GameState, dt: number): void {
  const hunter = state.hunter;
  hunter.stingerTimer += dt;
  while (
    hunter.stingerTimer >= CHORUS_CHARGE_TIME &&
    (hunter.stingerCharges || 0) < CHORUS_MAX_CHARGES
  ) {
    hunter.stingerTimer -= CHORUS_CHARGE_TIME;
    hunter.stingerCharges = Math.min(CHORUS_MAX_CHARGES, (hunter.stingerCharges || 0) + 1);
    logline(state, "STINGER DASH ready");
  }
}

/** Ravager: tick Rage decay out of combat. */
function updateRavager(state: GameState, dt: number): void {
  const hunter = state.hunter;
  if (hunter.rageStacks > 0) {
    hunter.rageDecayT -= dt;
    if (hunter.rageDecayT <= 0) {
      hunter.rageStacks = Math.max(0, hunter.rageStacks - 1);
      hunter.rageDecayT = 1;
    }
  } else {
    hunter.rageDecayT = 0;
  }
}

/** Shadow: charge & auto-fire Vanish when out of chase. */
function updateShadow(state: GameState, dt: number): void {
  const hunter = state.hunter;
  // Tick active vanish.
  if (hunter.vanishActive > 0) {
    hunter.vanishActive = Math.max(0, hunter.vanishActive - dt);
    if (hunter.vanishActive === 0) {
      hunter.vanishEmpowered = Math.max(hunter.vanishEmpowered, 1.5);
      logline(state, "VANISH ended — striking from the dark");
    }
  }
  if (hunter.vanishEmpowered > 0 && hunter.vanishActive === 0) {
    hunter.vanishEmpowered = Math.max(0, hunter.vanishEmpowered - dt);
  }

  // Auto-charge Vanish on a slow timer.
  hunter.vanishTimer += dt;
  if (hunter.vanishCharge < 1 && hunter.vanishTimer >= SHADOW_CHARGE_TIME) {
    hunter.vanishCharge = 1;
    hunter.vanishTimer = 0;
    logline(state, "VANISH ready");
  }

  // Auto-activate when out of chase for SHADOW_QUIET_TIME.
  const inChase = hunter.aiState === "chase" || (hunter.aiTarget !== null && hunter.aiChaseT > 0);
  const blockedByMechanic =
    hunter.stunTimer > 0 || hunter.blindTimer > 0 || hunter.carrying !== null;
  if (
    hunter.vanishCharge >= 1 &&
    !inChase &&
    !blockedByMechanic &&
    hunter.aiChaseT >= SHADOW_QUIET_TIME &&
    hunter.vanishActive <= 0
  ) {
    hunter.vanishCharge = 0;
    hunter.vanishTimer = 0;
    hunter.vanishActive = SHADOW_VANISH_DUR;
    // While vanished the next attack is empowered.
    hunter.vanishEmpowered = 1;
    logline(state, "VANISH — the Shadow slips away");
  }
}

/**
 * Per-frame dispatcher invoked from the main game loop. Each archetype ticks
 * its own timers; combat.ts and hunter.ts read the resulting fields.
 */
export function updateArchetype(state: GameState, dt: number): void {
  switch (state.archetypeId) {
    case "warden":
      updateWarden(state, dt);
      break;
    case "hollow":
      updateHollow(state, dt);
      break;
    case "chorus":
      updateChorus(state, dt);
      break;
    case "ravager":
      updateRavager(state, dt);
      break;
    case "shadow":
      updateShadow(state, dt);
      break;
    case "harvester":
    default:
      // Harvester uses fragmites.ts; no per-frame dispatch needed.
      break;
  }
}

/** Resets all hunters on a new match (called from startMatch). */
export function initArchetypeState(state: GameState): void {
  state.hunter.wardenStacks = 0;
  state.hunter.wardenDecayT = 0;
  state.hunter.stingerCharges = 0;
  state.hunter.stingerTimer = -CHORUS_CHARGE_TIME * 0.3; // small delay so the first charge trickles in
  state.hunter.rageStacks = 0;
  state.hunter.rageDecayT = 0;
  state.hunter.vanishCharge = 0;
  state.hunter.vanishTimer = -SHADOW_CHARGE_TIME * 0.4;
  state.hunter.vanishActive = 0;
  state.hunter.vanishEmpowered = 0;
  state.hunter.stalkReveal = state.survivors.map(() => 0);
  state.hunter.stalkT = state.survivors.map(() => 0);
  state.hunter.forceLunge = false;
  state.hazards = [];
}

/**
 * Returns the active hazard count for the given source archetype — used by
 * HUDs that want to surface "On" indicators (e.g. number of Warden Zones).
 */
export function hazardsActive(state: GameState, src: string): Hazard[] {
  return (state.hazards || []).filter((hz) => hz.src === src);
}
