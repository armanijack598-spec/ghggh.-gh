// Types for Nightfall Trials game engine (extracted from engine.ts lines 1-130).

export type Mode = "killer" | "survivor";
export type Loadout = { archetype: string; perks: string[]; addons: string[] };

export type SurvivorState =
  | "healthy"
  | "injured"
  | "downed"
  | "carried"
  | "shackled"
  | "dead"
  | "escaped";

export type HunterAiState = "patrol" | "chase";

export interface Ritual {
  x: number;
  y: number;
  prog: number;
  done: boolean;
  blocked: number;
  workers: number;
}

export interface Pole {
  x: number;
  y: number;
  occupant: Survivor | null;
}

export interface Gate {
  x: number;
  y: number;
  prog: number;
  open: boolean;
}

export interface Pallet {
  x: number;
  y: number;
  dropped: boolean;
  broken: boolean;
  stunTimer: number;
  vaultedRecently: number;
}

export interface Window {
  x: number;
  y: number;
  vaultedRecently: number;
}

export interface Locker {
  x: number;
  y: number;
  occupant: Survivor | null;
}

export interface Fragmite {
  x: number;
  y: number;
  taken: boolean;
  respawn: number;
  pulse: number;
}

export interface Hatch {
  x: number;
  y: number;
  open: boolean;
  closed: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
}

export interface BloodSplat {
  x: number;
  y: number;
  life: number;
  max: number;
  r: number;
}

export interface LogEntry {
  t: string;
  life: number;
}

/**
 * Lingering hazard zone on the ground (Warden's Judgment Charge).
 * Survivors standing inside suffer Hindered and small periodic damage.
 */
export interface Hazard {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  /** Optional tag describing the source archetype ("warden"). */
  src: string;
}

export interface StatusEffect {
  type: string;
  timer: number;
}

export interface RiftAnchor {
  x: number;
  y: number;
  pair: RiftPair;
  side: 0 | 1;
}

export interface RiftPair {
  id: number;
  cd: number;
  severed: boolean;
  pulse: number;
  a: RiftAnchor;
  b: RiftAnchor;
}

export interface Echo {
  x: number;
  y: number;
  dir: number;
  r: number;
  life: number;
  max: number;
  name: string;
  state: SurvivorState | "dead";
  stacks: number;
  grabImmuneTimer: number;
  recentlyFreedTimer: number;
  isEcho: boolean;
  speed: number;
}

export interface MatchStats {
  skillChecks: number;
  rescues: number;
  generators: number;
}

export interface PerkState {
  stacks: number;
  cd: number;
  cdMax: number;
}

export interface Cheats {
  revealFragmites: boolean;
  noPerkCooldowns: boolean;
  fragmiteMagnet: boolean;
  silentKiller: boolean;
  god: boolean;
  infStamina: boolean;
  infCharges: boolean;
  noSkillChecks: boolean;
  revealAll: boolean;
  fastRepair: boolean;
  speed: number;
}

export interface HookAnim {
  x: number;
  y: number;
  t: number;
  name: string;
}

export interface ExecutionState {
  target: Survivor;
  t: number;
  dur: number;
  struck: boolean;
}

export interface Survivor {
  id: number;
  name: string;
  x: number;
  y: number;
  r: number;
  state: SurvivorState;
  stacks: number;
  wiggle: number;
  recover: number;
  healBy: number;
  struggle: number;
  recentlyFreedTimer: number;
  enduranceTimer: number;
  sprintTimer: number;
  grabImmuneTimer: number;
  hitFlash: number;
  pole: Pole | null;
  task: unknown; // task assignment shape is never populated with a concrete object in engine.ts
  wanderT: number;
  dir: number;
  baseSpeed: number;
  seen: number;
  exitProg: number;
  bones: unknown[]; // never populated in engine.ts; shape unknown
  stamina: number;
  sprinting: boolean;
  sprintBurstCd: number;
  deadHardCharged: boolean;
  deadHardCd: number;
  adrenalineTimer: number;
  isPlayer: boolean;
  healing: number;
  healingSelf: boolean;
  healingOther: Survivor | null;
  unshackleTarget: Survivor | null;
  unshackleProg: number;
  ritualTarget: Ritual | null;
  ritualProg: number;
  gateTarget: Gate | null;
  scActive: boolean;
  scAngle: number;
  scDir: number;
  scZone: number;
  scNext: number;
  vaultCd: number;
  inLocker: Locker | null;
  deepWound: number;
  effects: StatusEffect[];
  hatchEscaped: boolean;
  /** Fragmite shards collected toward the next boon (0-3). */
  fragmites: number;
  /** Transient pickup flash used by the renderer. */
  fragmiteFlash: number;
  // AI / player transient fields set dynamically at runtime
  unProg?: number;
  riftFlash: number;
  riftCooldown: number;
  toolboxTimer: number;
  flashTimer: number;
  blindTimer: number;
  itemBoost?: number;
  _aiTask?: string;
  _decisiveAvailable?: boolean;
  _decisiveCd?: number;
  _unbreakableUsed?: boolean;
  _adrenalineUsed?: boolean;
  _healProg?: number;
  _medDrain?: number;
  _scTimer?: number;
  _sprintBurstActive?: boolean;
  _furiousBangT: number;
  cheats?: Cheats;
}

export interface Hunter {
  x: number;
  y: number;
  r: number;
  facing: number;
  speed: number;
  baseSpeed: number;
  atkCd: number;
  atkCdBase: number;
  swing: number;
  lunge: number;
  lungeCd: number;
  carrying: Survivor | null;
  exec: ExecutionState | null;
  shake: number;
  bloodlust: number;
  aiState: HunterAiState;
  /** Chase target: a real survivor, or a decoy Echo left behind by a rift. */
  aiTarget: Survivor | Echo | null;
  aiLastSeen: { x: number; y: number } | null;
  aiSearchT: number;
  aiPatrolTarget: { x: number; y: number } | null;
  aiStuckT: number;
  saveBestStacks: number;
  aiGuardT: number;
  aiGuardPos: { x: number; y: number } | null;
  aiChaseT: number;
  stunTimer: number;
  vaultCd: number;
  /** Set by flashlight blinds; absent until the hunter is first blinded. */
  blindTimer: number;
  /** Furious Banging perk timer; absent until the perk triggers. */
  _furiousBangT: number;
  /** Status effects shown on the killer HUD. */
  effects: StatusEffect[];
  /** Harvester archetype: shattered fragmites stacked toward a frenzy. */
  harvestStacks: number;
  /** Harvester archetype: remaining Harvest Frenzy time. */
  frenzyTimer: number;
  /** Warden archetype: Judgment stacks (0-3) that fuel an empowered next attack. */
  wardenStacks: number;
  /** Warden archetype: decay timer (s) after last landed hit; at 0 stacks reset to 0. */
  wardenDecayT: number;
  /** Chorus archetype: Stinger Dash charges (0-2) ready for an empowered lunge. */
  stingerCharges: number;
  /** Chorus archetype: accumulator (s) toward the next Stinger charge. */
  stingerTimer: number;
  /** Ravager archetype: Rage stacks (0-4) granting cooldown & speed. */
  rageStacks: number;
  /** Ravager archetype: decay timer (s) since last landed hit. */
  rageDecayT: number;
  /** Shadow archetype: Vanish charge (0 or 1) ready to auto-fire. */
  vanishCharge: number;
  /** Shadow archetype: accumulator (s) toward the next Vanish charge. */
  vanishTimer: number;
  /** Shadow archetype: remaining seconds of active Vanish (terror radius = 0). */
  vanishActive: number;
  /** Shadow archetype: while > 0, the next attack auto-lunges with bonus range. */
  vanishEmpowered: number;
  /** Hollow archetype: id of currently Stalked survivors (visible through walls). */
  stalkReveal: number[];
  /** Hollow archetype: per-survivor seconds spent out of terror radius. */
  stalkT: number[];
  /** Marks whether the next attack is forced into empowered/lunge behavior this frame. */
  forceLunge: boolean;
}

export interface GameState {
  mode: Mode;
  walls: Uint8Array;
  t: number;
  kills: number;
  escapes: number;
  sacrifices: number;
  ended: boolean;
  hunter: Hunter;
  terrorRadius: number;
  terrorMul: number;
  wiggleMul: number;
  unshackleMul: number;
  revealMul: number;
  ruin: boolean;
  corruptTimer: number;
  gateBar: number;
  survivors: Survivor[];
  rituals: Ritual[];
  poles: Pole[];
  gates: Gate[];
  blood: BloodSplat[];
  parts: Particle[];
  logs: LogEntry[];
  gatesPowered: boolean;
  reachable: Uint8Array;
  activeKillerPerks: string[];
  activeKillerAddons: string[];
  activeSurvPerks: string[];
  matchStats: MatchStats;
  pallets: Pallet[];
  windows: Window[];
  lockers: Locker[];
  hatch: Hatch;
  collapseTimer: number;
  collapseActive: boolean;
  huntersLeft: number;
  perkStates: Record<string, PerkState>;
  itemCharges: number;
  activeItem: string | null;
  rifts: RiftPair[];
  echoes: Echo[];
  /** Lingering hazard zones on the ground (Warden's Judgment Charge). */
  hazards: Hazard[];
  cheats: Cheats;
  hookAnim: HookAnim | null;
  killerLoadout: Loadout;
  mapRevealTimer: number;
  fragmites: Fragmite[];
  /** Id of the killer archetype in play (drives archetype mechanics). */
  archetypeId: string;
}
