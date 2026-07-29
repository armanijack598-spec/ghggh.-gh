// Match lifecycle, add-ons, endgame checks. Ported from engine.ts.
import type {
  GameState,
  Loadout,
  Mode,
  Survivor,
  Pole,
  RiftAnchor,
  RiftPair,
} from "./types";
import {
  ARCHETYPES,
  addonById,
  dist,
  type KillerAddon,
} from "./config";
import { makeHunter, makeSurvivor } from "./entities";
import { genWalls, floodFill, findSpot } from "./world";
import { spawnFragmites, FRAGMITE_COUNT } from "./fragmites";

/**
 * Creates a fresh GameState for a new match: generates the map, places the
 * hunter, survivors, rituals, poles, gates, rift anchors and hatch, then
 * applies the selected loadouts (killer perks/add-ons or survivor perks).
 */
function startMatch(
  opts: {
    mode: Mode;
    killerLoadout: Loadout;
    survLoadout: { perks: string[] };
  },
  killerPerks: string[],
  killerAddons: string[],
  survPerks: string[],
): GameState {
  const { mode } = opts;
  const archetype =
    mode === "killer"
      ? ARCHETYPES.find((c) => c.id === opts.killerLoadout.archetype)!
      : ARCHETYPES[0];
  const walls = genWalls();
  const reachable = floodFill(walls);
  const state = {
    mode,
    walls,
    t: 0,
    kills: 0,
    escapes: 0,
    sacrifices: 0,
    ended: false,
    hunter: makeHunter(archetype),
    terrorRadius: archetype.terror,
    terrorMul: 1,
    wiggleMul: 1,
    unshackleMul: 1,
    revealMul: 1,
    ruin: false,
    corruptTimer: 0,
    gateBar: 0,
    mapRevealTimer: 0,
    survivors: [] as Survivor[],
    rituals: [] as GameState["rituals"],
    poles: [] as Pole[],
    gates: [] as GameState["gates"],
    blood: [] as GameState["blood"],
    parts: [] as GameState["parts"],
    logs: [] as GameState["logs"],
    gatesPowered: false,
    reachable,
    activeKillerPerks: killerPerks,
    activeKillerAddons: killerAddons,
    activeSurvPerks: survPerks,
    matchStats: { skillChecks: 0, rescues: 0, generators: 0 },
    pallets: [] as GameState["pallets"],
    windows: [] as GameState["windows"],
    lockers: [] as GameState["lockers"],
    hatch: { x: 0, y: 0, open: false, closed: false },
    collapseTimer: 0,
    collapseActive: false,
    huntersLeft: 0,
    perkStates: {},
    itemCharges: 0,
    activeItem: null as string | null,
    fragmites: [] as GameState["fragmites"],
    archetypeId: archetype.id,
  } as GameState;

  const placed: { x: number; y: number }[] = [];
  const hunterSpot = findSpot(placed, 0, walls, reachable);
  state.hunter.x = hunterSpot.x;
  state.hunter.y = hunterSpot.y;
  placed.push(hunterSpot);

  for (let i = 0; i < 5; i++) {
    const spot = findSpot(placed, 260, walls, reachable);
    placed.push(spot);
    state.rituals.push({ x: spot.x, y: spot.y, prog: 0, done: false, blocked: 0, workers: 0 });
  }
  for (let i = 0; i < 8; i++) {
    const spot = findSpot(placed, 150, walls, reachable);
    placed.push(spot);
    state.poles.push({ x: spot.x, y: spot.y, occupant: null });
  }
  for (let i = 0; i < 2; i++) {
    const spot = findSpot(placed, 600, walls, reachable);
    placed.push(spot);
    state.gates.push({ x: spot.x, y: spot.y, prog: 0, open: false });
  }
  for (let i = 0; i < 4; i++) {
    const spot = findSpot(
      placed.concat([{ x: state.hunter.x, y: state.hunter.y }]),
      420,
      walls,
      reachable,
    );
    placed.push(spot);
    const survivor = makeSurvivor(i, spot);
    if (mode === "survivor" && i === 0) survivor.isPlayer = true;
    state.survivors.push(survivor);
  }

  // ── RIFT ANCHORS: paired teleport gates that only survivors can channel ──
  state.rifts = [];
  state.echoes = [];
  state.hazards = [];
  state.cheats = {
    god: false,
    infStamina: false,
    infCharges: false,
    noSkillChecks: false,
    revealAll: false,
    fastRepair: false,
    speed: 1,
    revealFragmites: false,
    noPerkCooldowns: false,
    fragmiteMagnet: false,
    silentKiller: false,
  };
  state.hookAnim = null;
  for (let i = 0; i < 5; i++) {
    const p1 = findSpot(placed, 130, walls, reachable);
    placed.push(p1);
    let p2 = findSpot(placed, 130, walls, reachable);
    for (let tries = 0; tries < 24; tries++) {
      const cand = findSpot(placed, 130, walls, reachable);
      if (dist(cand, p1) > dist(p2, p1)) p2 = cand;
    }
    placed.push(p2);
    const pair = { id: i, cd: 0, severed: false, pulse: 0 } as RiftPair;
    pair.a = { x: p1.x, y: p1.y, pair, side: 0 } as RiftAnchor;
    pair.b = { x: p2.x, y: p2.y, pair, side: 1 } as RiftAnchor;
    state.rifts.push(pair);
  }

  spawnFragmites(state, FRAGMITE_COUNT, placed);

  const hatchSpot = findSpot(placed, 200, walls, reachable);
  state.hatch = { x: hatchSpot.x, y: hatchSpot.y, open: false, closed: false };

  if (mode === "killer") {
    killerAddons.forEach((c) => applyAddons(c, state));
    if (killerPerks.includes("hex_ruin")) state.ruin = true;
    if (killerPerks.includes("corrupt")) {
      state.corruptTimer = 80;
      state.rituals
        .slice()
        .sort((a, b) => dist(b, state.hunter) - dist(a, state.hunter))
        .slice(0, 3)
        .forEach((r) => (r.blocked = 80));
      logline(state, "CORRUPT INTERVENTION — 3 rituals blocked");
    }
    if (killerPerks.includes("iron_grip")) state.wiggleMul *= 0.7;
    if (killerPerks.includes("no_way_out")) state.gateBar = 15;
    if (killerPerks.includes("hex_ruin")) logline(state, "HEX: RUIN — rituals will regress");
    if (killerPerks.includes("iron_grip")) logline(state, "IRON GRIP — grasp reinforced");
    if (killerPerks.includes("no_way_out"))
      logline(state, "NO WAY OUT — gates will bar for 15s");
    if (killerPerks.includes("bloodhound"))
      logline(state, "BLOODHOUND — trails intensified");
    if (killerPerks.includes("thanatoph")) logline(state, "THANATOPHOBIA — active");
    if (killerPerks.includes("agitation")) logline(state, "AGITATION — carry speed boosted");
    if (killerPerks.includes("save_the_best"))
      logline(state, "SAVE THE BEST FOR LAST — active");
    if (killerPerks.includes("fire_up")) logline(state, "FIRE UP — action speed scaling");
    if (killerPerks.includes("monstrous")) logline(state, "MONSTROUS SHRINE — active");
  } else {
    state.survivors.forEach((c) => {
      if (survPerks.includes("dead_hard")) c.deadHardCharged = true;
      if (survPerks.includes("unbreakable")) c._unbreakableUsed = false;
      if (survPerks.includes("decisive")) c._decisiveAvailable = true;
    });
  }

  return state;
}

/**
 * Applies a single killer add-on's stat effect to the match state and hunter,
 * and logs its activation.
 */
function applyAddons(addonId: string, state: GameState): void {
  switch (addonId) {
    case "razor_edge":
      state.hunter.atkCdBase *= 0.82;
      break;
    case "heavy_boots":
      state.hunter.baseSpeed *= 1.04;
      state.hunter.speed = state.hunter.baseSpeed;
      break;
    case "rust_chains":
      state.wiggleMul *= 0.75;
      break;
    case "tracker_lens":
      state.revealMul = 1.4;
      break;
    case "iron_maiden":
      state.terrorMul *= 1.22;
      break;
    case "bone_needle":
      state.unshackleMul *= 0.75;
      break;
    case "coiled_spring":
      state.hunter.lungeCd *= 0.85;
      break;
  }
  const addon: KillerAddon | undefined = addonById(addonId);
  if (addon) logline(state, "ADD-ON: " + addon.name);
}

/** Returns the hunter's effective terror radius, including active multipliers. */
function terrorR(state: GameState): number {
  if (state.cheats && state.cheats.silentKiller) return 0;
  // Shadow Vanish — terror radius suppressed while active.
  if (state.hunter && state.hunter.vanishActive > 0) {
    return 0;
  }
  return state.terrorRadius * state.terrorMul;
}

/** Pushes a new entry onto the match log, to be displayed for a few seconds. */
function logline(state: GameState, text: string): void {
  state.logs.unshift({ t: text, life: 5 });
}

/** Finds the nearest downed, grabbable survivor within pickup range of the hunter, if any. */
function findDownedNear(state: GameState): Survivor | null {
  let best: Survivor | null = null;
  let bestDist = 1e9;
  state.survivors.forEach((survivor) => {
    if (survivor.state !== "downed" || survivor.grabImmuneTimer > 0) return;
    const d = dist(survivor, state.hunter);
    if (d < bestDist) {
      bestDist = d;
      best = survivor;
    }
  });
  return bestDist < 52 ? best : null;
}

/** Finds the nearest unoccupied pole within shackling range of the hunter, if any. */
function findNearestPole(state: GameState): Pole | null {
  let best: Pole | null = null;
  let bestDist = 1e9;
  state.poles.forEach((pole) => {
    if (pole.occupant) return;
    const d = dist(pole, state.hunter);
    if (d < bestDist) {
      bestDist = d;
      best = pole;
    }
  });
  return bestDist < 62 ? best : null;
}

/** Finds the nearest unoccupied pole to the hunter, regardless of distance. */
function findNearestFreePole(state: GameState): Pole | null {
  let best: Pole | null = null;
  let bestDist = 1e9;
  state.poles.forEach((pole) => {
    if (pole.occupant) return;
    const d = dist(pole, state.hunter);
    if (d < bestDist) {
      bestDist = d;
      best = pole;
    }
  });
  return best;
}

/** Marks the gates as powered once all rituals are complete, applying NOED/no-one-left-behind effects. */
function checkPower(state: GameState): void {
  if (state.rituals.every((r) => r.done) && !state.gatesPowered) {
    state.gatesPowered = true;
    logline(state, "ALL RITUALS COMPLETE — gates powered");
    if (state.activeKillerPerks.includes("noed")) {
      state.survivors.forEach((s) => {
        if (s.state !== "dead" && s.state !== "escaped") {
          s.effects = s.effects || [];
          s.effects.push({ type: "exposed", timer: 999 });
        }
      });
      logline(state, "NO ONE ESCAPES DEATH — all Exposed!");
    }
    if (state.activeSurvPerks.includes("no_one_left")) {
      logline(state, "NO ONE LEFT BEHIND — all survivors +5% speed");
    }
  }
}

/** Starts the endgame collapse timer once any gate has been opened. */
function checkEnd(state: GameState): void {
  if (state.gates.some((g) => g.open) && !state.collapseActive) startCollapse(state);
}

/**
 * Ends the match if no survivors remain, or opens the hatch once exactly one
 * survivor is left (and it isn't already open/closed).
 */
function checkRemainingSurvivors(state: GameState): void {
  const remaining = state.survivors.filter(
    (s) => s.state !== "dead" && s.state !== "escaped" && !s.hatchEscaped,
  );
  if (remaining.length === 0) state.ended = true;
  if (remaining.length === 1 && !state.hatch.open && !state.hatch.closed) {
    state.hatch.open = true;
    logline(state, "The hatch opens...");
  }
}

/** Sacrifices every survivor if all remaining ones are currently shackled, ending the match. */
function checkAllShackled(state: GameState): void {
  const alive = state.survivors.filter((s) => s.state !== "dead" && s.state !== "escaped");
  if (alive.length === 0 || !alive.every((s) => s.state === "shackled")) return;
  alive.forEach((s) => {
    if (s.pole) s.pole.occupant = null;
    s.pole = null;
    s.state = "dead";
    state.sacrifices++;
    state.kills++;
  });
  logline(state, "ALL SURVIVORS SHACKLED — the entity claims them all");
  state.ended = true;
}

/** Begins the endgame collapse countdown if it isn't already active. */
function startCollapse(state: GameState): void {
  if (state.collapseActive) return;
  state.collapseActive = true;
  state.collapseTimer = 150;
  logline(state, "ENDGAME COLLAPSE — the realm is crumbling!");
}

/** Ticks down the collapse timer, killing all remaining survivors and ending the match when it expires. */
function updateCollapse(state: GameState, dt: number): void {
  if (!state.collapseActive) return;
  state.collapseTimer -= dt;
  if (state.collapseTimer <= 0) {
    state.survivors.forEach((s) => {
      if (s.state !== "dead" && s.state !== "escaped" && !s.hatchEscaped) {
        s.state = "dead";
        state.kills++;
        logline(state, s.name + " was claimed by the collapse");
      }
    });
    state.ended = true;
  }
}

export {
  startMatch,
  applyAddons,
  terrorR,
  logline,
  findDownedNear,
  findNearestPole,
  findNearestFreePole,
  checkPower,
  checkEnd,
  checkRemainingSurvivors,
  checkAllShackled,
  startCollapse,
  updateCollapse,
};
