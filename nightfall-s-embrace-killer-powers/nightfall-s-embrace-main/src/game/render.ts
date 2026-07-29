// Rendering / canvas drawing helpers for Nightfall Trials.
// (extracted from engine.ts lines 2609-3176).

import type { GameState, Survivor, Mode } from "./types";
import { TILE, GRID_W, GRID_H, HUNTER_R, ATTACK_R, ATTACK_HALF_ANGLE, LUNGE_R, cfg, dist } from "./config";
import { isWall, lineOfSight } from "./world";
import { terrorR } from "./match";

/** Module-level canvas context storage, set via _setDrawCtx and used by drawSurvivor/drawStacks. */
interface DrawFn {
  (state: GameState, ctx: CanvasRenderingContext2D, width: number, height: number, activeKillerPerks: string[], mode: Mode): void;
  _ctx?: CanvasRenderingContext2D;
}

/** Main draw entry point: renders the full game scene for the given viewpoint mode. */
export const draw: DrawFn = function draw(
  state: GameState,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  activeKillerPerks: string[],
  mode: Mode,
): void {
  const hunter = state.hunter;
  const shakeX = (Math.random() - 0.5) * hunter.shake;
  const shakeY = (Math.random() - 0.5) * hunter.shake;
  let camX: number, camY: number;
  if (mode === "killer") {
    camX = hunter.x - width / 2 + shakeX;
    camY = hunter.y - height / 2 + shakeY;
  } else {
    const survivor = state.survivors[0];
    camX = survivor.x - width / 2 + shakeX;
    camY = survivor.y - height / 2 + shakeY;
  }
  ctx.fillStyle = "#07070a";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(-camX, -camY);

  const tileMinX = Math.max(0, Math.floor(camX / TILE));
  const tileMaxX = Math.min(GRID_W - 1, Math.ceil((camX + width) / TILE));
  const tileMinY = Math.max(0, Math.floor(camY / TILE));
  const tileMaxY = Math.min(GRID_H - 1, Math.ceil((camY + height) / TILE));

  for (let ty = tileMinY; ty <= tileMaxY; ty++)
    for (let tx = tileMinX; tx <= tileMaxX; tx++) {
      if (isWall(tx, ty, state.walls)) continue;
      const noise = ((tx * 7 + ty * 13) % 5) / 60;
      ctx.fillStyle =
        "rgb(" + ((16 + noise * 70) | 0) + "," + ((17 + noise * 66) | 0) + "," + ((21 + noise * 60) | 0) + ")";
      ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
    }

  const bloodhound = activeKillerPerks.includes("bloodhound");
  state.blood.forEach((splat) => {
    const alpha = (splat.life / splat.max) * 0.55 * (bloodhound ? 1.5 : 1);
    ctx.fillStyle = "rgba(" + (bloodhound ? "255,70,70," : "120,18,28,") + alpha.toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(splat.x, splat.y, splat.r, 0, 6.29);
    ctx.fill();
  });

  for (let ty = tileMinY; ty <= tileMaxY; ty++)
    for (let tx = tileMinX; tx <= tileMaxX; tx++)
      if (isWall(tx, ty, state.walls)) {
        ctx.fillStyle = "#15161c";
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        ctx.fillStyle = "rgba(201,194,182,.055)";
        ctx.fillRect(tx * TILE, ty * TILE, TILE, 3);
        ctx.strokeStyle = "rgba(0,0,0,.55)";
        ctx.lineWidth = 1;
        ctx.strokeRect(tx * TILE + 0.5, ty * TILE + 0.5, TILE - 1, TILE - 1);
      }

  state.rituals.forEach((ritual) => {
    const blocked = ritual.blocked > 0;
    ctx.save();
    ctx.translate(ritual.x, ritual.y);
    ctx.strokeStyle = ritual.done
      ? "rgba(60,92,70,.9)"
      : blocked
        ? "rgba(179,18,42,.75)"
        : "rgba(201,194,182,.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = ritual.done ? "rgba(60,92,70,.35)" : "rgba(20,22,28,.9)";
    ctx.fill();
    if (!ritual.done && ritual.prog > 0) {
      ctx.strokeStyle = "#e8b64c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 17, -1.57, -1.57 + 6.283 * (ritual.prog / 100));
      ctx.stroke();
    }
    ctx.fillStyle = ritual.done ? "#7fae8c" : blocked ? "#ff6a6a" : "#9a948b";
    ctx.font = '11px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText(ritual.done ? "X" : blocked ? "BLOCKED" : Math.floor(ritual.prog) + "%", 0, 4);
    ctx.restore();
  });

  state.poles.forEach((pole) => {
    ctx.strokeStyle = pole.occupant ? "rgba(232,182,76,.85)" : "rgba(201,194,182,.22)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pole.x, pole.y + 12);
    ctx.lineTo(pole.x, pole.y - 20);
    ctx.lineTo(pole.x + 11, pole.y - 20);
    ctx.stroke();
  });

  state.gates.forEach((gate) => {
    const color = gate.open
      ? "#7fae8c"
      : state.gatesPowered
        ? state.gateBar > 0
          ? "#b3122a"
          : "#e8b64c"
        : "rgba(201,194,182,.2)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.strokeRect(gate.x - 16, gate.y - 22, 32, 44);
    if (state.gatesPowered) {
      ctx.fillStyle = color;
      ctx.font = '9px "IBM Plex Mono"';
      ctx.textAlign = "center";
      ctx.fillText(state.gateBar > 0 ? "BARRED " + Math.ceil(state.gateBar) : "EXIT", gate.x, gate.y + 34);
    }
  });

  // FRAGMITES — glowing shards that replaced pallets and windows.
  const revealFrag = !!(state.cheats && (state.cheats.revealFragmites || state.cheats.revealAll));
  (state.fragmites || []).forEach((frag) => {
    if (frag.taken) {
      const k = 1 - Math.min(1, frag.respawn / 16);
      ctx.save();
      ctx.globalAlpha = 0.12 + k * 0.12;
      ctx.strokeStyle = "rgba(155,126,200,.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(frag.x, frag.y, 10, 0, 6.29);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const bob = Math.sin(frag.pulse) * 2.5;
    const glow = 0.55 + Math.sin(frag.pulse * 1.4) * 0.18;
    ctx.save();
    ctx.translate(frag.x, frag.y + bob);
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, revealFrag ? 46 : 28);
    grad.addColorStop(0, "rgba(178,140,255," + glow.toFixed(2) + ")");
    grad.addColorStop(1, "rgba(120,80,190,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, revealFrag ? 46 : 28, 0, 6.29);
    ctx.fill();
    ctx.rotate(frag.pulse * 0.5);
    ctx.fillStyle = "rgba(214,190,255,.95)";
    ctx.strokeStyle = "rgba(120,80,190,.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(5.5, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-5.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });


  state.lockers.forEach((locker) => {
    ctx.save();
    ctx.translate(locker.x, locker.y);
    ctx.fillStyle = locker.occupant ? "rgba(60,50,40,.85)" : "rgba(40,38,35,.6)";
    ctx.fillRect(-12, -16, 24, 32);
    ctx.strokeStyle = "rgba(100,80,60,.4)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-12, -16, 24, 32);
    ctx.strokeStyle = "rgba(100,80,60,.3)";
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.lineTo(-2, 10);
    ctx.stroke();
    ctx.restore();
  });

  drawRifts(state, ctx);
  drawHazards(state, ctx);
  drawStalkAuras(state, ctx);

  if (state.hatch.open || state.hatch.closed) {
    ctx.save();
    ctx.translate(state.hatch.x, state.hatch.y);
    ctx.fillStyle = state.hatch.closed ? "rgba(40,35,30,.8)" : "rgba(10,10,15,.85)";
    ctx.strokeStyle = state.hatch.closed ? "rgba(100,80,60,.3)" : "rgba(232,182,76,.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, 6.29);
    ctx.fill();
    ctx.stroke();
    if (!state.hatch.closed) {
      ctx.strokeStyle = "rgba(232,182,76,.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, 6.29);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (mode === "killer") {
    ctx.strokeStyle = "rgba(179,18,42,.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hunter.x, hunter.y, terrorR(state), 0, 6.29);
    ctx.stroke();
  }

  state.survivors.forEach((survivor) => drawSurvivor(survivor, state, mode));
  drawHunter(state, ctx);
  drawEchoes(state, ctx);
  drawActionFx(state, ctx, mode);

  state.parts.forEach((part) => {
    const alpha = part.life / part.max;
    ctx.fillStyle = "rgba(190,26,40," + alpha.toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(part.x, part.y, part.r, 0, 6.29);
    ctx.fill();
  });

  ctx.restore();
  drawVignette(ctx, width, height);
};

/** Draws rift anchor pairs and their connecting tether line. */
export function drawRifts(state: GameState, ctx: CanvasRenderingContext2D): void {
  const time = state.t;
  for (const pair of state.rifts || []) {
    for (const anchor of [pair.a, pair.b]) {
      ctx.save();
      ctx.translate(anchor.x, anchor.y);
      const ready = !pair.severed && pair.cd <= 0;
      const col = pair.severed ? "120,110,100" : ready ? "126,174,200" : "160,140,90";
      const pulse = 0.5 + 0.5 * Math.sin(time * (ready ? 2.4 : 1) + anchor.side * 2);
      if (!pair.severed) {
        const gradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
        gradient.addColorStop(0, "rgba(" + col + "," + (0.3 * pulse).toFixed(3) + ")");
        gradient.addColorStop(1, "rgba(" + col + ",0)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, 6.29);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(" + col + "," + (pair.severed ? 0.3 : 0.5 + 0.35 * pulse).toFixed(3) + ")";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * 6.283 + time * (ready ? 0.6 : 0.1);
        const rr = 14 + (k % 2 === 0 ? 4 : -3);
        if (k === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.closePath();
      ctx.stroke();
      if (pair.severed) {
        ctx.strokeStyle = "rgba(179,18,42,.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, -12);
        ctx.lineTo(12, 12);
        ctx.moveTo(12, -12);
        ctx.lineTo(-12, 12);
        ctx.stroke();
      } else if (pair.cd > 0) {
        ctx.fillStyle = "rgba(232,182,76,.8)";
        ctx.font = '9px "IBM Plex Mono"';
        ctx.textAlign = "center";
        ctx.fillText(Math.ceil(pair.cd) + "s", 0, 28);
      }
      if (pair.pulse > 0) {
        ctx.strokeStyle = "rgba(126,174,200," + (pair.pulse * 0.8).toFixed(3) + ")";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 14 + (1 - pair.pulse) * 40, 0, 6.29);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (!pair.severed) {
      ctx.save();
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -time * 20;
      ctx.strokeStyle = "rgba(126,174,200,.12)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pair.a.x, pair.a.y);
      ctx.lineTo(pair.b.x, pair.b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }
}

/** Draws fading echo silhouettes left behind by rift travel. */
export function drawEchoes(state: GameState, ctx: CanvasRenderingContext2D): void {
  for (const echo of state.echoes || []) {
    const alpha = Math.min(1, echo.life / echo.max) * 0.55;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(126,174,200,.7)";
    ctx.beginPath();
    ctx.arc(echo.x, echo.y, echo.r || 11, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = "rgba(180,220,240,.9)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.5;
    ctx.strokeStyle = "rgba(126,174,200,.6)";
    ctx.beginPath();
    ctx.arc(echo.x, echo.y, (echo.r || 11) + 6 + Math.sin(state.t * 8) * 2, 0, 6.29);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draws archetype hazards on the ground. Currently the Warden uses these
 * for Judgment Charge — lingering rings that damage survivors standing in
 * them. Other archetypes can hook into the same array in the future.
 */
export function drawHazards(state: GameState, ctx: CanvasRenderingContext2D): void {
  if (!state.hazards) return;
  for (const hz of state.hazards) {
    const alpha = Math.min(1, hz.life / hz.max);
    ctx.save();
    ctx.globalAlpha = alpha * 0.55;
    if (hz.src === "warden") {
      // Outer dashed ring + dense inner fill.
      ctx.fillStyle = "rgba(179,18,42,.25)";
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.r, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,90,90,.85)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.r, 0, 6.29);
      ctx.stroke();
      ctx.setLineDash([]);
      // Inner glow that pulses while the zone is active.
      ctx.globalAlpha = alpha * (0.35 + 0.25 * Math.sin(state.t * 5));
      ctx.fillStyle = "rgba(255,90,90,.18)";
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.r * 0.6, 0, 6.29);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(201,194,182,.2)";
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.r, 0, 6.29);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draws a faint aura around Hollow-Stalked survivors so the killer can
 * lock onto them through walls.
 */
export function drawStalkAuras(state: GameState, ctx: CanvasRenderingContext2D): void {
  if (!state.hunter || state.archetypeId !== "hollow") return;
  const reveal = state.hunter.stalkReveal || [];
  for (let i = 0; i < state.survivors.length; i++) {
    const surv = state.survivors[i];
    if (!surv) continue;
    if (!reveal[i]) continue;
    if (surv.state === "dead" || surv.state === "escaped") continue;
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(state.t * 6);
    ctx.strokeStyle = "rgba(180,180,255,.85)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(surv.x, surv.y, 20, 0, 6.29);
    ctx.stroke();
    ctx.strokeStyle = "rgba(200,200,255,.5)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(surv.x, surv.y, 30 + Math.sin(state.t * 4) * 3, 0, 6.29);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}
/** Draws transient effects: shackle burst, flashlight beam, rift flash, and map reveal auras. */
export function drawActionFx(state: GameState, ctx: CanvasRenderingContext2D, mode: Mode): void {
  if (state.hookAnim) {
    const k = state.hookAnim.t / 1.2;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = "rgba(232,182,76,.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.hookAnim.x, state.hookAnim.y - 6, 10 + k * 46, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = "rgba(232,182,76,.9)";
    ctx.font = '10px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText("SHACKLED", state.hookAnim.x, state.hookAnim.y - 40 - k * 16);
    ctx.restore();
  }
  if (mode !== "survivor") return;
  const survivor = state.survivors[0];

  if (survivor.flashTimer && survivor.flashTimer > 0) {
    const gradient = ctx.createRadialGradient(survivor.x, survivor.y, 6, survivor.x, survivor.y, 230);
    gradient.addColorStop(0, "rgba(255,244,200,.5)");
    gradient.addColorStop(1, "rgba(255,244,200,0)");
    ctx.save();
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(survivor.x, survivor.y);
    ctx.arc(survivor.x, survivor.y, 230, (survivor.dir || 0) - 0.42, (survivor.dir || 0) + 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (survivor.riftFlash && survivor.riftFlash > 0) {
    ctx.save();
    ctx.globalAlpha = survivor.riftFlash;
    ctx.strokeStyle = "rgba(126,174,200,.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(survivor.x, survivor.y, 8 + (0.7 - survivor.riftFlash) * 70, 0, 6.29);
    ctx.stroke();
    ctx.restore();
  }

  if ((state.mapRevealTimer && state.mapRevealTimer > 0) || (state.cheats && state.cheats.revealAll)) {
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.5;
    state.rituals.forEach((ritual) => {
      ctx.strokeStyle = ritual.done ? "rgba(127,174,140,.5)" : "rgba(232,182,76,.5)";
      ctx.beginPath();
      ctx.arc(ritual.x, ritual.y, 26, 0, 6.29);
      ctx.stroke();
    });
    state.gates.forEach((gate) => {
      ctx.strokeStyle = "rgba(127,174,140,.5)";
      ctx.beginPath();
      ctx.arc(gate.x, gate.y, 30, 0, 6.29);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (state.cheats && state.cheats.revealAll) {
    ctx.save();
    ctx.strokeStyle = "rgba(179,18,42,.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(survivor.x, survivor.y);
    ctx.lineTo(state.hunter.x, state.hunter.y);
    ctx.stroke();
    ctx.restore();
  }
}

/** Returns whether a survivor is currently visible to the killer (terror radius or line-of-sight). */
export function survVisible(survivor: Survivor, state: GameState): boolean {
  if (survivor.inLocker) return false;
  const hunter = state.hunter;
  const d = dist(survivor, hunter);
  return !!(
    d < terrorR(state) * state.revealMul ||
    (d < 900 && lineOfSight(hunter.x, hunter.y, survivor.x, survivor.y, state.walls))
  );
}

/** Draws a single survivor body, aura effects, status labels, and capture stacks. */
export function drawSurvivor(survivor: Survivor, state: GameState, mode: Mode): void {
  const ctx = draw._ctx as CanvasRenderingContext2D;
  if (survivor.state === "dead" || survivor.state === "escaped") return;
  const isKillerView = mode === "killer";
  const visible =
    survVisible(survivor, state) || survivor.state === "shackled" || survivor.state === "carried" || !isKillerView;
  const alpha = visible ? 1 : 0.14;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (survivor.recentlyFreedTimer > 0) {
    const glow = 0.55 + 0.45 * Math.sin(state.t * 6);
    const gradient = ctx.createRadialGradient(survivor.x, survivor.y, 4, survivor.x, survivor.y, 34);
    gradient.addColorStop(0, "rgba(232,182,76," + (0.34 * glow).toFixed(3) + ")");
    gradient.addColorStop(1, "rgba(232,182,76,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(survivor.x, survivor.y, 34, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = "rgba(232,182,76," + (0.75 * glow).toFixed(3) + ")";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(survivor.x, survivor.y, survivor.r + 8, 0, 6.29);
    ctx.stroke();
  }
  const downed = survivor.state === "downed";
  const bodyColor =
    survivor.hitFlash > 0
      ? "#ff6b6b"
      : survivor.state === "healthy"
        ? "#cfd4c9"
        : survivor.state === "injured"
          ? "#c98a86"
          : downed
            ? "#8f5f5f"
            : "#d9c58f";
  ctx.save();
  ctx.translate(survivor.x, survivor.y);
  if (downed) ctx.rotate(1.2);
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, survivor.r * 0.78, survivor.r, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.5)";
  ctx.beginPath();
  ctx.arc(0, -survivor.r * 0.8, survivor.r * 0.5, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(0, -survivor.r * 0.85, survivor.r * 0.44, 0, 6.29);
  ctx.fill();
  if (survivor.isPlayer && mode === "survivor") {
    ctx.strokeStyle = "#44ccaa";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, survivor.r + 4, 0, 6.29);
    ctx.stroke();
  }
  ctx.restore();
  if (!visible) {
    ctx.restore();
    return;
  }
  drawStacks(survivor, state, ctx);
  ctx.textAlign = "center";
  ctx.font = '9px "IBM Plex Mono"';
  let label = "";
  let labelColor = "#9a948b";
  if (survivor.state === "shackled") {
    label = "SHACKLED " + Math.ceil(survivor.struggle) + "s";
    labelColor = "#e8b64c";
  } else if (survivor.state === "carried") {
    label = "WIGGLE " + Math.floor(survivor.wiggle) + "%";
    labelColor = "#e8b64c";
  } else if (downed) {
    label = "DOWNED " + Math.floor(survivor.recover) + "%";
    labelColor = "#ff6a6a";
  }
  if (label) {
    ctx.fillStyle = labelColor;
    ctx.fillText(label, survivor.x, survivor.y + survivor.r + 26);
  }
  if (survivor.recentlyFreedTimer > 0) {
    ctx.fillStyle = "#e8b64c";
    ctx.font = '600 9px "IBM Plex Mono"';
    ctx.fillText(
      "RECENTLY FREED - " + Math.ceil(survivor.recentlyFreedTimer) + "s",
      survivor.x,
      survivor.y + survivor.r + 38,
    );
  }
  ctx.fillStyle = "rgba(201,194,182,.45)";
  ctx.font = '8px "IBM Plex Mono"';
  ctx.fillText(survivor.isPlayer ? survivor.name + " (YOU)" : survivor.name, survivor.x, survivor.y - survivor.r - 24);
  ctx.restore();
}

/** Draws the ring of capture-progress stacks around a survivor's head. */
export function drawStacks(survivor: Survivor, state: GameState, ctx: CanvasRenderingContext2D): void {
  const threshold = cfg.captureThreshold;
  const radius = survivor.r + 9;
  const centerY = survivor.y - survivor.r - 12;
  const gap = 0.16;
  const segLen = (6.283 - gap * threshold) / threshold;
  const marked = survivor.stacks >= threshold;
  const pulse = marked ? 0.6 + 0.4 * Math.sin(state.t * 7) : 1;
  for (let i = 0; i < threshold; i++) {
    const start = -1.57 + i * (segLen + gap) + gap / 2;
    const end = start + segLen;
    const filled = i < survivor.stacks;
    let color = "rgba(201,194,182,.16)";
    if (filled) {
      const frac = (i + 1) / threshold;
      color =
        frac <= 1 / 3
          ? "rgba(232,182,76," + pulse.toFixed(2) + ")"
          : frac <= 2 / 3
            ? "rgba(217,84,31," + pulse.toFixed(2) + ")"
            : "rgba(220,24,44," + pulse.toFixed(2) + ")";
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = filled ? 4 : 2.4;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.arc(survivor.x, centerY, radius, start, end);
    ctx.stroke();
  }
  if (marked) {
    ctx.strokeStyle = "rgba(220,24,44," + (0.3 * pulse).toFixed(2) + ")";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(survivor.x, centerY, radius, 0, 6.29);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.font = '600 9px "IBM Plex Mono"';
  ctx.fillStyle = marked ? "#ff5c5c" : survivor.stacks > 0 ? "#e8b64c" : "rgba(201,194,182,.4)";
  ctx.fillText(survivor.stacks + "/" + threshold, survivor.x, centerY + radius + 11);
  if (marked) {
    ctx.fillStyle = "#ff5c5c";
    ctx.font = '600 8px "IBM Plex Mono"';
    ctx.fillText("MARKED", survivor.x, centerY - radius - 6);
  }
}

/** Draws the hunter body, attack cone, weapon swing, and execution overlay. */
export function drawHunter(state: GameState, ctx: CanvasRenderingContext2D): void {
  const hunter = state.hunter;
  const facing = hunter.facing;
  ctx.save();
  ctx.translate(hunter.x, hunter.y);
  const range = hunter.lunge > 0 ? LUNGE_R : ATTACK_R;
  const gradient = ctx.createRadialGradient(0, 0, 6, 0, 0, range);
  gradient.addColorStop(0, "rgba(179,18,42,.30)");
  gradient.addColorStop(1, "rgba(179,18,42,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, facing - ATTACK_HALF_ANGLE, facing + ATTACK_HALF_ANGLE);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(179,18,42," + (hunter.atkCd <= 0 ? 0.45 : 0.16) + ")";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(facing - ATTACK_HALF_ANGLE) * range, Math.sin(facing - ATTACK_HALF_ANGLE) * range);
  ctx.arc(0, 0, range, facing - ATTACK_HALF_ANGLE, facing + ATTACK_HALF_ANGLE);
  ctx.lineTo(0, 0);
  ctx.stroke();
  ctx.rotate(facing);
  ctx.fillStyle = "#0f1015";
  ctx.beginPath();
  ctx.ellipse(-4, 0, HUNTER_R * 1.06, HUNTER_R * 1.24, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#23252d";
  ctx.beginPath();
  ctx.arc(0, 0, HUNTER_R, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = "rgba(232,182,76,.22)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#1a1c22";
  ctx.beginPath();
  ctx.arc(2, -HUNTER_R * 0.78, 5.5, 0, 6.29);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(2, HUNTER_R * 0.78, 5.5, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#c9c2b6";
  ctx.beginPath();
  ctx.arc(5, 0, 6.4, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#b3122a";
  ctx.fillRect(7, -2.4, 4, 1.6);
  ctx.fillRect(7, 0.8, 4, 1.6);

  // Shadow Vanish: paint a violet ghost tint over the killer while active.
  if (hunter.vanishActive > 0) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "#1a1a32";
    ctx.beginPath();
    ctx.arc(0, 0, HUNTER_R, 0, 6.29);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "rgba(190,150,255,.8)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, HUNTER_R + 4, 0, 6.29);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  let weaponAngle = 0;
  if (hunter.exec) {
    const progress = hunter.exec.t / hunter.exec.dur;
    weaponAngle = progress < 0.6 ? -1.4 * (progress / 0.6) : 1.5 * ((progress - 0.6) / 0.4);
  } else if (hunter.swing > 0) {
    weaponAngle = -0.9 + (1 - hunter.swing / 0.26) * 1.9;
  }

  ctx.save();
  ctx.rotate(weaponAngle);
  ctx.strokeStyle = "#9aa0a6";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(HUNTER_R * 0.5, 0);
  ctx.lineTo(HUNTER_R * 0.5 + ATTACK_R * 0.62, 0);
  ctx.stroke();
  ctx.strokeStyle = "rgba(179,18,42,.75)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(HUNTER_R * 0.5 + 16, 0);
  ctx.lineTo(HUNTER_R * 0.5 + ATTACK_R * 0.62, 0);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  if (state.archetypeId === "shadow" && hunter.vanishActive > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(190,150,255," + (0.6 + 0.3 * Math.sin(state.t * 8)).toFixed(3) + ")";
    ctx.font = '600 10px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText("VANISH " + hunter.vanishActive.toFixed(1) + "s", hunter.x, hunter.y - 28);
    ctx.restore();
  }

  if (state.archetypeId === "warden" && (hunter.wardenStacks || 0) > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(255,90,90,.85)";
    ctx.font = '600 10px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText("JUDGMENT " + "●".repeat(hunter.wardenStacks || 0) + "○".repeat(3 - (hunter.wardenStacks || 0)), hunter.x, hunter.y - 28);
    ctx.restore();
  }

  if (state.archetypeId === "chorus" && (hunter.stingerCharges || 0) > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(126,174,200,.9)";
    ctx.font = '600 10px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText("STINGER " + "●".repeat(hunter.stingerCharges || 0) + "○".repeat(2 - (hunter.stingerCharges || 0)), hunter.x, hunter.y - 28);
    ctx.restore();
  }

  if (state.archetypeId === "ravager" && (hunter.rageStacks || 0) > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(255,160,40,.95)";
    ctx.font = '600 10px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText("RAGE " + "●".repeat(hunter.rageStacks || 0) + "○".repeat(4 - (hunter.rageStacks || 0)), hunter.x, hunter.y - 28);
    ctx.restore();
  }

  if (hunter.exec) {
    const target = hunter.exec.target;
    ctx.strokeStyle = "rgba(220,24,44,.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(target.x, target.y, 20 + Math.sin(state.t * 20) * 4, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = "#ff5c5c";
    ctx.font = '600 11px "IBM Plex Mono"';
    ctx.textAlign = "center";
    ctx.fillText("EXECUTING", target.x, target.y - 34);
  }
}

/** Draws the darkened radial vignette overlay covering the whole canvas. */
export function drawVignette(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 2,
    120,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.62,
  );
  gradient.addColorStop(0, "rgba(7,7,10,0)");
  gradient.addColorStop(1, "rgba(7,7,10,.82)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

/** Sets the module-level canvas context used internally by drawSurvivor. */
export function _setDrawCtx(ctx: CanvasRenderingContext2D): void {
  draw._ctx = ctx;
}
