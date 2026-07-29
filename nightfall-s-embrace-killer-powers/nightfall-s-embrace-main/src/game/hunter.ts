// De-minified from engine.ts (updateHunterAI, moveHunter, updateHunterPlayer)
import type { GameState, Hunter, Survivor, Echo } from "./types";
import { cfg, ATTACK_R, dist } from "./config";
import { lineOfSight, hunterClear, findSpot, pathfind } from "./world";
import { terrorR, logline, findNearestFreePole, findDownedNear } from "./match";
import { attack, pickupDowned, dropSurvivor, shackleSurvivor, doExecute, spawnParticles } from "./combat";
import { getPerkState } from "./perks";
import { hunterBoonMul } from "./fragmites";
import { ravagerRageMul } from "./archetypes";
/**
 * Updates the killer AI (bot-controlled hunter): target selection, chase, execution,
 * carrying/hooking survivors, guarding, blindness, downed pickups, and patrol/search.
 */
export function updateHunterAI(dt: number, state: GameState): void {
  const hunter = state.hunter;
  const activePerks = state.activeKillerPerks;

  hunter.atkCd = Math.max(0, hunter.atkCd - dt);
  hunter.lungeCd = Math.max(0, hunter.lungeCd - dt);
  hunter.swing = Math.max(0, hunter.swing - dt);
  hunter.lunge = Math.max(0, hunter.lunge - dt);
  hunter.shake *= 0.86;
  hunter.aiChaseT = Math.max(0, hunter.aiChaseT - dt);
  if (hunter.aiGuardT > 0) hunter.aiGuardT -= dt;

  if (hunter.exec) {
    hunter.exec.t += dt;
    if (hunter.exec.t > 1.05 && !hunter.exec.struck) {
      hunter.exec.struck = true;
      hunter.shake = 16;
      spawnParticles(state, hunter.exec.target.x, hunter.exec.target.y, 40);
    }
    if (hunter.exec.t >= hunter.exec.dur) doExecute(state);
    return;
  }
  if (hunter.stunTimer > 0) return;

  let bestTarget = null;
  let bestScore = -1e9;
  const candidates: Array<Survivor | Echo> = [...state.survivors, ...(state.echoes || [])];
  for (const candidate of candidates) {
    if (
      candidate.state === "dead" ||
      candidate.state === "escaped" ||
      candidate.state === "shackled" ||
      ("inLocker" in candidate && candidate.inLocker)
    )
      continue;
    const distance = dist(candidate, hunter);
    if (
      !(
        distance < terrorR(state) * state.revealMul ||
        (distance < 700 && lineOfSight(hunter.x, hunter.y, candidate.x, candidate.y, state.walls))
      )
    )
      continue;
    let score = -distance;
    if (candidate.state === "downed") score += 50;
    score += candidate.stacks * 80;
    if ("isEcho" in candidate && candidate.isEcho) score += 40;
    if (state.rituals.some((ritual) => !ritual.done && dist(ritual, candidate) < 40)) score += 30;
    if (candidate.grabImmuneTimer > 0) score -= 200;
    if (candidate.recentlyFreedTimer > 0) score -= 100;
    if (score > bestScore) {
      bestScore = score;
      bestTarget = candidate;
    }
  }

  if (bestTarget) {
    hunter.aiState = "chase";
    hunter.aiTarget = bestTarget;
    hunter.aiLastSeen = { x: bestTarget.x, y: bestTarget.y };
    hunter.aiSearchT = 5;
    hunter.aiChaseT += dt;
  } else if (hunter.aiState === "chase") {
    hunter.aiSearchT -= dt;
    if (hunter.aiSearchT <= 0) {
      hunter.aiState = "patrol";
      hunter.aiTarget = null;
      hunter.aiLastSeen = null;
      hunter.aiChaseT = 0;
    }
  }

  hunter.bloodlust = hunter.aiChaseT > 8 ? Math.min(3, Math.floor((hunter.aiChaseT - 8) / 5)) : 0;

  if (hunter.carrying) {
    const carried = hunter.carrying;
    carried.x = hunter.x + Math.cos(hunter.facing - 1.2) * 10;
    carried.y = hunter.y + Math.sin(hunter.facing - 1.2) * 10 - 14;
    carried.wiggle += dt * (100 / 16) * state.wiggleMul;
    if (carried.wiggle >= 100) {
      dropSurvivor(state, false);
      logline(state, carried.name + " wriggled out");
      return;
    }
    if (carried.stacks >= cfg.captureThreshold) {
      hunter.carrying = null;
      carried.state = "downed";
      carried.wiggle = 0;
      hunter.exec = { target: carried, t: 0, dur: 1.75, struck: false };
      logline(state, "EXECUTION — " + carried.name);
      return;
    }
    const speedMul = activePerks.includes("agitation") ? 1 : 0.9;
    const pole = findNearestFreePole(state);
    if (pole) {
      if (dist(pole, hunter) < 50) {
        shackleSurvivor(state, carried, pole);
        hunter.aiStuckT = 0;
        hunter.aiGuardT = 6;
        hunter.aiGuardPos = { x: pole.x, y: pole.y };
        return;
      }
      const prevX = hunter.x;
      const prevY = hunter.y;
      moveHunter(state, pole.x, pole.y, dt, speedMul);
      hunter.facing = Math.atan2(pole.y - hunter.y, pole.x - hunter.x);
      if (Math.hypot(hunter.x - prevX, hunter.y - prevY) < 2) {
        hunter.aiStuckT += dt;
        if (hunter.aiStuckT > 4) {
          dropSurvivor(state, false);
          logline(state, carried.name + " wriggled out");
          hunter.aiStuckT = 0;
          return;
        }
      } else {
        hunter.aiStuckT = 0;
      }
    } else {
      moveHunter(state, hunter.x, hunter.y - 40, dt, speedMul);
    }
    return;
  }

  if (hunter.aiGuardT > 0 && hunter.aiGuardPos) {
    const distToGuard = dist(hunter, hunter.aiGuardPos);
    const guardPos = hunter.aiGuardPos ?? hunter;
    const threat = state.survivors.find(
      (survivor) =>
        survivor.state !== "dead" &&
        survivor.state !== "escaped" &&
        survivor.state !== "shackled" &&
        dist(survivor, guardPos) < 300,
    );
    if (threat) {
      hunter.aiState = "chase";
      hunter.aiTarget = threat;
      hunter.aiLastSeen = { x: threat.x, y: threat.y };
      hunter.aiSearchT = 5;
      hunter.aiGuardT = 0;
    } else if (distToGuard > 60) {
      moveHunter(state, hunter.aiGuardPos.x, hunter.aiGuardPos.y, dt, 0.8);
      hunter.facing = Math.atan2(hunter.aiGuardPos.y - hunter.y, hunter.aiGuardPos.x - hunter.x);
    } else {
      const angle = state.t * 1.2;
      const orbitX = hunter.aiGuardPos.x + Math.cos(angle) * 50;
      const orbitY = hunter.aiGuardPos.y + Math.sin(angle) * 50;
      moveHunter(state, orbitX, orbitY, dt, 0.6);
      hunter.facing = Math.atan2(orbitY - hunter.y, orbitX - hunter.x);
    }
    return;
  }

  if (hunter.blindTimer > 0) {
    hunter.facing += dt * 2.4;
    moveHunter(
      state,
      hunter.x + Math.cos(hunter.facing) * 40,
      hunter.y + Math.sin(hunter.facing) * 40,
      dt,
      0.35,
    );
    return;
  }

  const downed = findDownedNear(state);
  if (downed && dist(downed, hunter) < 52) {
    const protector = state.survivors.find(
      (survivor) => survivor !== downed && survivor.state === "healthy" && dist(survivor, hunter) < 120,
    );
    if (!protector || hunter.atkCd > 0) {
      pickupDowned(state, downed);
      return;
    } else {
      hunter.facing = Math.atan2(protector.y - hunter.y, protector.x - hunter.x);
      if (
        hunter.atkCd <= 0 &&
        lineOfSight(hunter.x, hunter.y, protector.x, protector.y, state.walls)
      ) {
        attack(state, dist(protector, hunter) > ATTACK_R * 0.7 && hunter.lungeCd <= 0);
      }
      return;
    }
  }

  if (hunter.aiState === "chase" && hunter.aiTarget) {
    const target = hunter.aiTarget;
    if (target.state === "dead" || target.state === "escaped" || target.state === "shackled") {
      hunter.aiTarget = null;
      hunter.aiState = "patrol";
      hunter.aiChaseT = 0;
      return;
    }
    const distToTarget = dist(target, hunter);
    hunter.facing = Math.atan2(target.y - hunter.y, target.x - hunter.x);
    if (
      distToTarget < ATTACK_R - 10 &&
      hunter.atkCd <= 0 &&
      lineOfSight(hunter.x, hunter.y, target.x, target.y, state.walls)
    ) {
      const shouldLunge = distToTarget > ATTACK_R * 0.6 && hunter.lungeCd <= 0;
      attack(state, shouldLunge);
      if (
        activePerks.includes("save_the_best") &&
        hunter.saveBestStacks < 8
      ) {
        hunter.saveBestStacks++;
        hunter.atkCd *= Math.max(0.4, 1 - 0.12 * hunter.saveBestStacks);
      }
    } else {
      const interceptX = target.x + Math.cos(target.dir) * 20;
      const interceptY = target.y + Math.sin(target.dir) * 20;
      const bloodlustMul = 1 + hunter.bloodlust * 0.03;
      moveHunter(state, interceptX, interceptY, dt, 1 * bloodlustMul);
    }
    return;
  }

  let searchPoint = hunter.aiLastSeen;
  if (!searchPoint) {
    const activeRituals = state.rituals.filter((ritual) => !ritual.done);
    if (activeRituals.length) {
      searchPoint = activeRituals.reduce((best, ritual) => (ritual.prog > best.prog ? ritual : best));
    } else {
      if (!hunter.aiPatrolTarget || dist(hunter, hunter.aiPatrolTarget) < 60) {
        hunter.aiPatrolTarget = findSpot([], 0, state.walls, state.reachable);
      }
      searchPoint = hunter.aiPatrolTarget;
    }
  }
  if (searchPoint) {
    hunter.facing = Math.atan2(searchPoint.y - hunter.y, searchPoint.x - hunter.x);
    moveHunter(state, searchPoint.x, searchPoint.y, dt, 0.75);
    if (hunter.aiLastSeen && dist(hunter, hunter.aiLastSeen) < 60) hunter.aiLastSeen = null;
  }
}

/**
 * Moves the hunter toward a target point, using pathfinding fallback when no direct
 * line of sight exists, honoring lunge/swing speed multipliers.
 */
export function moveHunter(
  state: GameState,
  targetX: number,
  targetY: number,
  dt: number,
  speedMul: number,
): void {
  const hunter = state.hunter;
  const dx = targetX - hunter.x;
  const dy = targetY - hunter.y;
  const distance = Math.hypot(dx, dy) || 1;
  // Ravager Rage stacks grant +2% move speed per stack.
  const rage = state.archetypeId === "ravager" ? ravagerRageMul(hunter) : { speed: 1, cd: 1 };
  let speed = hunter.speed * speedMul * hunterBoonMul(state) * rage.speed;
  if (hunter.lunge > 0) speed *= 1.85;
  if (hunter.swing > 0) speed *= 0.55;
  const step = speed * dt * 60;
  let dirX = dx / distance;
  let dirY = dy / distance;
  if (!lineOfSight(hunter.x, hunter.y, targetX, targetY, state.walls)) {
    const path = pathfind(state.walls, hunter.x, hunter.y, targetX, targetY);
    if (path) {
      dirX = path.dx;
      dirY = path.dy;
    }
  }
  const nextX = hunter.x + dirX * step;
  const nextY = hunter.y + dirY * step;
  if (hunterClear(nextX, hunter.y, state.walls)) hunter.x = nextX;
  if (hunterClear(hunter.x, nextY, state.walls)) hunter.y = nextY;
}

/**
 * Updates the player-controlled hunter: cooldown ticks, execution handling,
 * facing toward the cursor, and WASD/arrow-key movement with perk-based speed modifiers.
 */
export function updateHunterPlayer(
  dt: number,
  state: GameState,
  keys: Record<string, boolean>,
  mouse: { x: number; y: number },
  viewW: number,
  viewH: number,
): void {
  const hunter = state.hunter;
  hunter.atkCd = Math.max(0, hunter.atkCd - dt);
  hunter.lungeCd = Math.max(0, hunter.lungeCd - dt);
  hunter.swing = Math.max(0, hunter.swing - dt);
  hunter.lunge = Math.max(0, hunter.lunge - dt);
  hunter.shake *= 0.86;

  const centerX = viewW / 2;
  const centerY = viewH / 2;
  hunter.facing = Math.atan2(mouse.y - centerY, mouse.x - centerX);

  if (hunter.exec) {
    hunter.exec.t += dt;
    if (hunter.exec.t > 1.05 && !hunter.exec.struck) {
      hunter.exec.struck = true;
      hunter.shake = 16;
      spawnParticles(state, hunter.exec.target.x, hunter.exec.target.y, 40);
    }
    if (hunter.exec.t >= hunter.exec.dur) doExecute(state);
    return;
  }
  if (hunter.stunTimer > 0) return;

  let moveX = 0;
  let moveY = 0;
  if (keys.w || keys.arrowup) moveY -= 1;
  if (keys.s || keys.arrowdown) moveY += 1;
  if (keys.a || keys.arrowleft) moveX -= 1;
  if (keys.d || keys.arrowright) moveX += 1;

  let atkCdMul = state.archetypeId === "ravager" ? ravagerRageMul(hunter).cd : 1;
  let speed = hunter.speed * hunterBoonMul(state) * (state.archetypeId === "ravager" ? ravagerRageMul(hunter).speed : 1);
  if (hunter.carrying) speed *= 0.9;
  if (hunter.lunge > 0) speed *= 1.85;
  if (hunter.swing > 0) speed *= 0.55;
  if (state.activeKillerPerks.includes("furious_bang") && hunter._furiousBangT > 0) {
    hunter._furiousBangT -= dt;
    speed *= 1.05;
  }
  if (state.activeKillerPerks.includes("noed") && state.gatesPowered) speed *= 1.08;
  if (state.activeKillerPerks.includes("play_food")) {
    const playFoodState = getPerkState(state, "play_food");
    if (playFoodState) speed *= 1 + 0.03 * playFoodState.stacks;
  }

  if (moveX || moveY) {
    const magnitude = Math.hypot(moveX, moveY) || 1;
    const step = speed * dt * 60;
    const nextX = hunter.x + (moveX / magnitude) * step;
    const nextY = hunter.y + (moveY / magnitude) * step;
    if (hunterClear(nextX, hunter.y, state.walls)) hunter.x = nextX;
    if (hunterClear(hunter.x, nextY, state.walls)) hunter.y = nextY;
  }
}
