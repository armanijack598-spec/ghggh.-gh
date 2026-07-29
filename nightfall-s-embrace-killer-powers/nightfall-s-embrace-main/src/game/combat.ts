// De-minified from engine.ts lines 1109-1329.
import { ATTACK_HALF_ANGLE, ATTACK_R, LUNGE_R, cfg, rand } from "./config";
import type { GameState, Hunter, Pole, Survivor } from "./types";
import { lineOfSight } from "./world";
import { checkEnd, findDownedNear, findNearestPole, logline } from "./match";
import { severRift, isExposed } from "./interactions";
import { getPerkState, setPerkCooldown, addPerkStack } from "./perks";
import { hunterVaultClear } from "./world";
import { addEffect } from "./fragmites";
import {
  spawnWardenHazard,
  applyHollowStalkHit,
  chorusLungeRange,
  shadowEmpowerLunge,
  ravagerRageMul,
  WARDEN_DECAY_TIME,
  RAVAGER_DECAY_TIME,
} from "./archetypes";

/** Returns true if survivor `target` is within attack range/arc of the hunter. */
export function inAttackArc(target: Survivor, range: number, state: GameState): boolean {
  const distToHunter = Math.hypot(target.x - state.hunter.x, target.y - state.hunter.y);
  if (distToHunter > range + target.r) return false;
  let angleDiff = Math.atan2(target.y - state.hunter.y, target.x - state.hunter.x) - state.hunter.facing;
  for (; angleDiff > Math.PI; ) angleDiff -= Math.PI * 2;
  for (; angleDiff < -Math.PI; ) angleDiff += Math.PI * 2;
  return Math.abs(angleDiff) <= ATTACK_HALF_ANGLE + (target.r / Math.max(distToHunter, 1)) * 0.6;
}

/** Performs a hunter attack (normal or lunge) against the closest survivor in the attack arc. */
export function attack(state: GameState, lungeRequested: boolean): void {
  const hunter = state.hunter;
  if (hunter.exec || hunter.atkCd > 0) return;
  if (hunter.carrying) {
    hunter.atkCd = 0.5;
    return;
  }

  // Archetype-driven empowered attacks.
  const archId = state.archetypeId;
  const wardenEmpowered = archId === "warden" && (hunter.wardenStacks || 0) >= 3;
  const chorusEmpowered = archId === "chorus" && (hunter.stingerCharges || 0) > 0 && hunter.lungeCd <= 0;
  const shadowEmpower = shadowEmpowerLunge(state);

  const willLunge =
    (lungeRequested && hunter.lungeCd <= 0) ||
    wardenEmpowered ||
    chorusEmpowered ||
    shadowEmpower.empower;

  let range = willLunge ? LUNGE_R : ATTACK_R;
  if (willLunge) {
    if (archId === "chorus" && chorusEmpowered) range = chorusLungeRange(1);
    else if (archId === "shadow" && shadowEmpower.empower) range = LUNGE_R * shadowEmpower.rangeMul;
  }

  if (willLunge && hunter.lungeCd <= 0) {
    hunter.lunge = 0.32;
    let cdMul = 1;
    if (archId === "chorus" && chorusEmpowered) cdMul = 0.5;
    hunter.lungeCd = 3.2 * cdMul;
    if (archId === "chorus" && chorusEmpowered) {
      hunter.stingerCharges = Math.max(0, (hunter.stingerCharges || 0) - 1);
      logline(state, "STINGER DASH — lunging!");
    }
    if (archId === "warden" && wardenEmpowered) {
      hunter.wardenStacks = 0;
      hunter.wardenDecayT = WARDEN_DECAY_TIME;
      spawnParticles(state, hunter.x, hunter.y, 10);
      logline(state, "JUDGMENT CHARGE — empowered strike");
    }
    if (archId === "shadow" && shadowEmpower.empower) {
      hunter.vanishEmpowered = 0;
      logline(state, "VANISH strikes — emerging from the dark");
    }
  }

  hunter.swing = 0.26;
  hunter.atkCd = hunter.atkCdBase;
  let target: Survivor | null = null;
  for (const survivor of state.survivors) {
    if (
      survivor.state === "dead" ||
      survivor.state === "escaped" ||
      survivor.state === "shackled"
    )
      continue;
    if (
      inAttackArc(survivor, range, state) &&
      lineOfSight(hunter.x, hunter.y, survivor.x, survivor.y, state.walls) &&
      (!target || Math.hypot(survivor.x - hunter.x, survivor.y - hunter.y) < Math.hypot(target.x - hunter.x, target.y - hunter.y))
    )
      target = survivor;
  }
  if (!target) return;
  const hit = target;
  // Ravager Rage stacks reduce attack cooldown.
  const rageCd = state.archetypeId === "ravager" ? ravagerRageMul(hunter).cd : 1;
  hunter.atkCd = hunter.atkCdBase * 1.35 * rageCd;
  hit.hitFlash = 0.5;
  hunter.shake = 8;
  spawnParticles(state, hit.x, hit.y, 16);
  applyHit(state, hit);

  // ── Archetype: post-hit triggers ──
  if (archId === "warden") {
    // Every basic landed hit spawns a Judgment hazard at the target's feet.
    spawnWardenHazard(state, hit.x, hit.y, wardenEmpowered ? 1.4 : 1);
    // Empowered hits add Hindered on top of the standard wound.
    if (wardenEmpowered) addEffect(hit, "hindered", 3);
    if (!wardenEmpowered) {
      hunter.wardenStacks = Math.min(3, (hunter.wardenStacks || 0) + 1);
      hunter.wardenDecayT = WARDEN_DECAY_TIME;
    }
  } else if (archId === "hollow") {
    if ((hunter.stalkReveal || [])[hit.id] === 1) applyHollowStalkHit(state, hit);
  } else if (archId === "ravager") {
    // Basic landed hits fuel Rage stacks (lunge hits also stack).
    hunter.rageStacks = Math.min(4, (hunter.rageStacks || 0) + 1);
    hunter.rageDecayT = RAVAGER_DECAY_TIME;
  }
}

/** Applies the effect of a landed hit on a survivor (wound, down, exposed, endurance, god mode). */
export function applyHit(state: GameState, target: Survivor): void {
  if (state.cheats && state.cheats.god && target.isPlayer) {
    target.hitFlash = 0.3;
    logline(state, "GOD MODE — the blow passes through you");
    return;
  }
  if (state.activeKillerPerks && state.activeKillerPerks.includes("devour_hope")) {
    const devourState = getPerkState(state, "devour_hope");
    if (devourState && devourState.stacks >= 3 && !isExposed(target)) {
      target.effects = target.effects || [];
      target.effects.push({ type: "exposed", timer: 999 });
    }
  }
  if (target.enduranceTimer > 0 && target.state !== "downed") {
    target.enduranceTimer = 0;
    target.sprintTimer = Math.max(target.sprintTimer, 3);
    logline(state, target.name + " — ENDURANCE absorbed the hit");
    return;
  }
  if (target.state === "healthy" && isExposed(target)) {
    target.state = "downed";
    target.recover = 0;
    target.wiggle = 0;
    target.effects = target.effects.filter((effect) => effect.type !== "exposed");
    logline(state, target.name + " EXPOSED — instantly downed!");
    return;
  }
  if (target.state === "healthy") {
    target.state = "injured";
    target.sprintTimer = Math.max(target.sprintTimer, 2.2);
    logline(state, target.name + " wounded");
  } else if (target.state === "injured") {
    target.state = "downed";
    target.recover = 0;
    target.wiggle = 0;
    logline(state, target.name + " is DOWN");
  } else if (target.state === "downed") {
    target.recover = Math.max(0, target.recover - 25);
  }
}

/** Hunter's primary action: shackle a carried survivor, sever a rift, or pick up a downed survivor. */
export function actionPrimary(state: GameState): void {
  const hunter = state.hunter;
  if (hunter.exec || hunter.stunTimer > 0) return;
  if (hunter.carrying) {
    const pole = findNearestPole(state);
    if (pole) shackleSurvivor(state, hunter.carrying, pole);
    return;
  }
  if (severRift(state)) return;
  const downed = findDownedNear(state);
  if (downed) pickupDowned(state, downed);
}

/** Picks up a downed survivor, accounting for anti-tunnel and Decisive Strike escapes. */
export function pickupDowned(state: GameState, target: Survivor): void {
  const hunter = state.hunter;
  if (target.recentlyFreedTimer > 0) {
    target.state = "injured";
    target.wiggle = 100;
    target.grabImmuneTimer = 5;
    target.sprintTimer = Math.max(target.sprintTimer, 2);
    logline(state, "ANTI-TUNNEL — " + target.name + " wriggled free instantly");
    hunter.shake = 6;
    hunter.atkCd = Math.max(hunter.atkCd, 1.2);
    return;
  }
  if (target._decisiveAvailable && state.activeSurvPerks.includes("decisive")) {
    target._decisiveAvailable = false;
    target._decisiveCd = 40;
    target.state = "injured";
    target.grabImmuneTimer = 4;
    target.sprintTimer = Math.max(target.sprintTimer, 2.5);
    hunter.atkCd = Math.max(hunter.atkCd, 2);
    hunter.shake = 10;
    logline(state, "DECISIVE STRIKE — " + target.name + " stabbed free!");
    return;
  }
  target.state = "carried";
  target.wiggle = 0;
  hunter.carrying = target;
  logline(state, "Carrying " + target.name);
}

/** Drops the currently carried survivor, either onto the ground downed or wounded and knocked back. */
export function dropSurvivor(state: GameState, downOnDrop: boolean): void {
  const hunter = state.hunter;
  if (!hunter.carrying) return;
  const survivor = hunter.carrying;
  hunter.carrying = null;
  survivor.wiggle = 0;
  if (downOnDrop) {
    survivor.state = "downed";
    logline(state, survivor.name + " dropped");
  } else {
    survivor.state = "injured";
    hunter.atkCd = Math.max(hunter.atkCd, 1.6);
    hunter.shake = 8;
    survivor.grabImmuneTimer = 4;
    survivor.sprintTimer = Math.max(survivor.sprintTimer, 2.5);
    const angle = Math.atan2(survivor.y - hunter.y, survivor.x - hunter.x) || rand(0, 6.28);
    const newX = survivor.x + Math.cos(angle) * 30;
    const newY = survivor.y + Math.sin(angle) * 30;
    if (hunterVaultClear(newX, newY, state.walls)) {
      survivor.x = newX;
      survivor.y = newY;
    }
  }
}

/** Shackles a carried survivor onto a pole, applying perk effects (Fire Up, Hangman's Trick, Devour Hope, etc). */
export function shackleSurvivor(state: GameState, survivor: Survivor, pole: Pole): void {
  const hunter = state.hunter;
  state.hookAnim = { x: pole.x, y: pole.y, t: 0, name: survivor.name };
  hunter.carrying = null;
  pole.occupant = survivor;
  survivor.pole = pole;
  survivor.state = "shackled";
  survivor.x = pole.x;
  survivor.y = pole.y - 6;
  let struggleTime = 60;
  if (state.activeKillerPerks.includes("fire_up")) {
    const doneCount = state.rituals.filter((ritual) => ritual.done).length;
    struggleTime *= Math.max(0.5, 1 - 0.06 * doneCount);
  }
  if (state.activeKillerPerks.includes("hangmans_trick")) struggleTime *= 0.85;
  survivor.struggle = struggleTime;
  survivor.stacks++;
  logline(state, survivor.name + " shackled — implant " + survivor.stacks + "/" + cfg.captureThreshold);
  if (survivor.stacks >= cfg.captureThreshold)
    logline(state, survivor.name + " is MARKED — execution available");
  if (state.activeKillerPerks.includes("devour_hope")) {
    addPerkStack(state, "devour_hope", 1);
    const devourState = getPerkState(state, "devour_hope");
    if (devourState && devourState.stacks === 3) logline(state, "DEVOUR HOPE — all survivors Exposed!");
    if (devourState && devourState.stacks >= 5)
      logline(state, "DEVOUR HOPE — execution available on anyone");
  }
  if (state.activeKillerPerks.includes("bbq_chili")) {
    setPerkCooldown(state, "bbq_chili", 40);
    logline(state, "BARBECUE & CHILI — auras revealed");
  }
  if (state.activeKillerPerks.includes("pop_goes")) {
    setPerkCooldown(state, "pop_goes", 45);
    logline(state, "POP GOES THE WEASEL — next kick regresses 30%");
  }
}

/** Frees a shackled survivor from their pole, granting Recently Freed / Endurance / sprint and Borrowed Time. */
export function unshackleSurvivor(state: GameState, survivor: Survivor): void {
  if (survivor.pole) {
    survivor.pole.occupant = null;
    survivor.pole = null;
  }
  survivor.state = "injured";
  survivor.recentlyFreedTimer = cfg.antiTunnelWindow;
  survivor.enduranceTimer = cfg.enduranceDur;
  survivor.sprintTimer = cfg.sprintDur;
  if (state.activeSurvPerks.includes("borrowed_time")) {
    survivor.enduranceTimer = 12;
    setPerkCooldown(state, "borrowed_time", 40);
    logline(state, "BORROWED TIME — " + survivor.name + " has Endurance");
  }
  logline(state, survivor.name + " was unshackled — RECENTLY FREED");
}

/** Determines the current valid execution target for the hunter, if any (carried or nearby downed, marked). */
export function executeTarget(state: GameState): Survivor | null {
  const hunter = state.hunter;
  if (hunter.carrying && hunter.carrying.stacks >= cfg.captureThreshold) return hunter.carrying;
  const downed = findDownedNear(state);
  return downed && downed.stacks >= cfg.captureThreshold ? downed : null;
}

/** Begins the execution animation/state on the current execution target, if any. */
export function tryExecute(state: GameState): void {
  const hunter = state.hunter;
  if (hunter.exec) return;
  const target = executeTarget(state);
  if (target) {
    if (hunter.carrying === target) hunter.carrying = null;
    target.state = "downed";
    target.wiggle = 0;
    target.x = hunter.x + Math.cos(hunter.facing) * 30;
    target.y = hunter.y + Math.sin(hunter.facing) * 30;
    hunter.exec = { target, t: 0, dur: 1.75, struck: false };
    logline(state, "EXECUTION — " + target.name);
  }
}

/** Finalizes an in-progress execution: kills the target and checks for match end. */
export function doExecute(state: GameState): void {
  const hunter = state.hunter;
  const target = hunter.exec!.target;
  target.state = "dead";
  state.kills++;
  hunter.exec = null;
  hunter.shake = 22;
  spawnParticles(state, target.x, target.y, 70);
  logline(state, target.name + " has been executed");
  checkEnd(state);
}

/** Spawns `count` generic particles at (x, y) for hit/kill visual feedback. */
export function spawnParticles(state: GameState, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const angle = rand(0, 6.28);
    const speed = rand(30, 190);
    state.parts.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: rand(0.3, 0.9),
      max: 0.9,
      r: rand(1, 3.4),
    });
  }
}

/** Spawns a blood splat near a survivor, capping the total blood pool size. */
export function spawnBlood(state: GameState, survivor: Survivor): void {
  state.blood.push({
    x: survivor.x + rand(-4, 4),
    y: survivor.y + rand(-4, 4),
    life: 9,
    max: 9,
    r: rand(2, 4.5),
  });
  if (state.blood.length > 460) state.blood.shift();
}



