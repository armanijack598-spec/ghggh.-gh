// Constants and data tables for Nightfall Trials game engine
import type { Loadout } from "./types";
// (extracted from engine.ts lines 131-714, plus tail sections around
// ITEM_MAX_CHARGES and SURV_ITEMS).

export const TILE = 40;
export const GRID_W = 46;
export const GRID_H = 46;
export const HUNTER_R = 17;
export const KILLER_R = 17;
// Both were originally `ch`/`dh`, each equal to 12. `ch` sizes a freshly
// created survivor's collision radius; `dh` is used as the collision-check
// radius passed into `circleClear` (see `$t` in engine.ts).
export const SURVIVOR_R = 12;
export const SURVIVOR_CLEARANCE_R = 12;
export const ATTACK_R = 74;
export const ATTACK_HALF_ANGLE = 0.8;
export const LUNGE_R = 118;

export const cfg = {
  captureThreshold: 3,
  antiTunnelWindow: 10,
  enduranceDur: 10,
  sprintDur: 5,
  sprintMul: 1.15,
  survSprintMul: 1.45,
  survSprintDur: 5,
  survStaminaMax: 3,
  survStaminaRegen: 0.9,
  skillCheckInterval: 6,
  skillCheckSpeed: 2.8,
};

export interface Archetype {
  id: string;
  name: string;
  desc: string;
  speed: number;
  terror: number;
  ico: string;
  /** Power name surfaced on the loadout and HUD. */
  powerName: string;
  /** Short tagline shown beneath the loadout card. */
  powerDesc: string;
  /** Font Awesome class for the power icon on the HUD. */
  powerIco: string;
}

export interface KillerPerk {
  id: string;
  name: string;
  ico: string;
  desc: string;
  st?: number;
  ms?: number;
  cd?: number;
  cdm?: number;
}

export interface KillerAddon {
  id: string;
  name: string;
  ico: string;
  desc: string;
}

export interface SurvivorPerk {
  id: string;
  name: string;
  ico: string;
  desc: string;
  cd?: number;
  cdm?: number;
  st?: number;
  ms?: number;
}

export interface SurvivorItem {
  id: string;
  name: string;
  ico: string;
  desc: string;
}

export const ARCHETYPES: Archetype[] = [
  {
    id: "warden",
    name: "THE WARDEN",
    desc: "Heavy, relentless. Wider terror radius, punishing attacks.",
    speed: 2.42,
    terror: 340,
    ico: "fa-gavel",
    powerName: "JUDGMENT CHARGE",
    powerDesc: "Each landed basic attack grants a stack (max 3). At 3 stacks, the next attack auto-lunges with +25% range and applies Hindered. Stacks decay if you don't hit for 8s.",
    powerIco: "fa-shield-halved",
  },
  {
    id: "hollow",
    name: "THE HOLLOW",
    desc: "Silent stalker. Tighter terror radius, faster recovery.",
    speed: 2.36,
    terror: 250,
    ico: "fa-ghost",
    powerName: "STALK MARK",
    powerDesc: "Survivors who linger outside your terror radius for 6s become Stalked. You see them through walls; hitting them applies Hindered 6s. Mark decays when they enter your radius.",
    powerIco: "fa-eye-low-vision",
  },
  {
    id: "chorus",
    name: "THE CHORUS",
    desc: "Swift and erratic. Higher speed, weaker grip.",
    speed: 2.6,
    terror: 310,
    ico: "fa-bolt",
    powerName: "STINGER DASH",
    powerDesc: "Auto-gain a Stinger charge every 14s (max 2). Spending one on a lunge extends its range by 35% and halves its cooldown.",
    powerIco: "fa-bolt-lightning",
  },
  {
    id: "ravager",
    name: "THE RAVAGER",
    desc: "Brutal and aggressive. Faster attacks, moderate terror radius.",
    speed: 2.55,
    terror: 280,
    ico: "fa-axe",
    powerName: "RAGE FRENZY",
    powerDesc: "Each landed basic attack grants a Rage stack (max 4): -8% attack cooldown and +2% move speed per stack. Stacks decay after 5s of no hits.",
    powerIco: "fa-fire-flame-curved",
  },
  {
    id: "harvester",
    name: "THE HARVESTER",
    desc: "Feeds on the realm. Shatters fragmites on contact — every 4 shards trigger a Harvest Frenzy (speed, faster attacks, survivors revealed).",
    speed: 2.44,
    terror: 300,
    ico: "fa-hand-sparkles",
    powerName: "FRAGMITE SHATTER",
    powerDesc: "Walking over a fragmite shatters it and stacks toward a Harvest Frenzy. Four shattered = +18% speed, faster attacks, survivors revealed for 12s.",
    powerIco: "fa-hand-sparkles",
  },
  {
    id: "shadow",
    name: "THE SHADOW",
    desc: "Nearly invisible. Tiny terror radius, slower but stealthy.",
    speed: 2.3,
    terror: 200,
    ico: "fa-user-secret",
    powerName: "VANISH",
    powerDesc: "Auto-gain a Vanish charge every 28s. When 4s pass without a chase, Vanish fires: terror radius drops to 0 for 5s and your next attack becomes a guaranteed super-lunge with +30% range.",
    powerIco: "fa-user-ninja",
  },
];

export const KILLER_PERKS: KillerPerk[] = [
  {
    id: "hex_ruin",
    name: "HEX: RUIN",
    ico: "fa-fire-flame-curved",
    desc: "Unattended rituals regress 1.2%/s.",
  },
  {
    id: "corrupt",
    name: "CORRUPT INTERVENTION",
    ico: "fa-ban",
    desc: "The 3 farthest rituals are blocked for 80s.",
  },
  {
    id: "iron_grip",
    name: "IRON GRIP",
    ico: "fa-hand-fist",
    desc: "Wiggle progress is 30% slower in your grasp.",
  },
  {
    id: "no_way_out",
    name: "NO WAY OUT",
    ico: "fa-door-closed",
    desc: "Exit gates are barred for 15s once powered.",
  },
  {
    id: "bloodhound",
    name: "BLOODHOUND",
    ico: "fa-droplet",
    desc: "Blood trails burn brighter and last twice as long.",
  },
  {
    id: "thanatoph",
    name: "THANATOPHOBIA",
    ico: "fa-skull-crossbones",
    desc: "Ritual speed -6% per injured trespasser.",
  },
  {
    id: "agitation",
    name: "AGITATION",
    ico: "fa-tower-broadcast",
    desc: "Carry speed +18%. Faster hooking.",
  },
  {
    id: "save_the_best",
    name: "SAVE THE BEST FOR LAST",
    ico: "fa-star",
    desc: "Attack cooldown -12% per basic hit, max 8 stacks.",
    st: 1,
    ms: 8,
  },
  {
    id: "fire_up",
    name: "FIRE UP",
    ico: "fa-fire",
    desc: "Action speed +6% per completed ritual (pickup, shackle).",
    st: 1,
    ms: 5,
  },
  {
    id: "monstrous",
    name: "MONSTROUS SHRINE",
    ico: "fa-eye-evil",
    desc: "Shackle struggle timer 25% faster when you are far away.",
  },
  {
    id: "play_food",
    name: "PLAY WITH YOUR FOOD",
    ico: "fa-utensils",
    desc: "End a chase: gain +3% move speed per stack. Lose stacks on hitting obsession.",
    st: 1,
    ms: 3,
  },
  {
    id: "devour_hope",
    name: "DEVOUR HOPE",
    ico: "fa-skull",
    desc: "Each shackle grants a token. 3 tokens: Exposed. 5 tokens: execute anyone.",
    st: 1,
    ms: 5,
  },
  {
    id: "noed",
    name: "NO ONE ESCAPES DEATH",
    ico: "fa-skull-crossbones",
    desc: "When gates are powered, all survivors become Exposed and you gain +8% speed.",
  },
  {
    id: "pop_goes",
    name: "POP GOES THE WEASEL",
    ico: "fa-jack-o-lantern",
    desc: "After shackling, next ritual kick regresses 30%.",
    cd: 1,
    cdm: 45,
  },
  {
    id: "bbq_chili",
    name: "BARBECUE & CHILI",
    ico: "fa-fire-burner",
    desc: "After shackling, reveal all survivors within 60m for 6s.",
    cd: 1,
    cdm: 40,
  },
  {
    id: "nurses_calling",
    name: "NURSE'S CALLING",
    ico: "fa-eye-low-vision",
    desc: "See the aura of survivors healing within 28m.",
  },
  {
    id: "blood_warden",
    name: "BLOOD WARDEN",
    ico: "fa-shield-virus",
    desc: "Gates are blocked for 20s after the first gate opens.",
  },
  {
    id: "remember_me",
    name: "REMEMBER ME",
    ico: "fa-brain",
    desc: "Hitting your obsession adds a token. Gates open 8% slower per stack.",
    st: 1,
    ms: 4,
  },
  {
    id: "furious_bang",
    name: "FURIOUS BANG",
    ico: "fa-hammer",
    desc: "Breaking a pallet gives +5% speed for 10s.",
    st: 1,
    ms: 3,
  },
  {
    id: "coulrophobia",
    name: "COULROPHOBIA",
    ico: "fa-mask",
    desc: "Survivors in your terror radius have 25% slower action speed.",
  },
  {
    id: "hangmans_trick",
    name: "HANGMAN'S TRICK",
    ico: "fa-link-slash",
    desc: "Shackle struggle drains 15% faster. Unshackling takes 20% longer.",
  },
  {
    id: "nemesis",
    name: "NEMESIS",
    ico: "fa-scale-balanced",
    desc: "Your obsession starts with 2 stacks. Hitting them gives +1 stack.",
    st: 1,
    ms: 6,
  },
  {
    id: "hex_devour",
    name: "HEX: DEVOUR HOPE",
    ico: "fa-skull",
    desc: "Each shackle grants a token. 3 tokens: Exposed. 5 tokens: execute anyone.",
    st: 1,
    ms: 5,
  },
  {
    id: "knock_out",
    name: "KNOCK OUT",
    ico: "fa-hand-fist",
    desc: "Downed survivors' recovery speed -50%.",
    st: 1,
    ms: 3,
  },
  {
    id: "deer_stalker",
    name: "DEER STALKER",
    ico: "fa-paw",
    desc: "See the aura of all downed survivors within 40m.",
  },
  {
    id: "hex_haunting",
    name: "HEX: HAUNTING GROUND",
    ico: "fa-ghost",
    desc: "Survivors cleansing your hex totems are stunned for 5s.",
  },
  {
    id: "rapid_brutality",
    name: "RAPID BRUTALITY",
    ico: "fa-fire-flame-simple",
    desc: "Bloodlust threshold 30% faster. Breaking pallets grants +3% speed.",
  },
  {
    id: "rancor",
    name: "RANCOR",
    ico: "fa-eye-evil",
    desc: "Your obsession's aura is always visible. Hitting obsession: +1 stack. On execution: +2 stacks.",
    st: 1,
    ms: 8,
  },
  {
    id: "hex_noed_v2",
    name: "HEX: NOED",
    ico: "fa-skull-crossbones",
    desc: "When gates are powered, all survivors become Exposed. Destroyable hex totem.",
  },
  {
    id: "trail_torment",
    name: "TRAIL OF TORMENT",
    ico: "fa-shoe-prints",
    desc: "While breaking a pallet or wall, you have no terror radius. Grants Undetectable.",
  },
  {
    id: "fearmonger",
    name: "FEARMONGER",
    ico: "fa-mask",
    desc: "Survivors in your terror radius have -10% healing and repair speed. Causes exhaustion.",
    st: 1,
    ms: 4,
  },
];

export const KILLER_ADDONS: KillerAddon[] = [
  { id: "razor_edge", name: "RAZOR EDGE", ico: "fa-scissors", desc: "Attack cooldown -18%." },
  { id: "heavy_boots", name: "HEAVY BOOTS", ico: "fa-shoe-prints", desc: "Movement speed +4%." },
  { id: "rust_chains", name: "RUSTED CHAINS", ico: "fa-link", desc: "Wiggle speed -25%." },
  {
    id: "tracker_lens",
    name: "TRACKER LENS",
    ico: "fa-eye",
    desc: "Reveals trespassers within 1.4x terror radius.",
  },
  { id: "iron_maiden", name: "IRON MAIDEN", ico: "fa-drum", desc: "Terror radius +22%." },
  {
    id: "bone_needle",
    name: "BONE NEEDLE",
    ico: "fa-syringe",
    desc: "Shackle implant sticks: -25% unshackle speed.",
  },
  {
    id: "coiled_spring",
    name: "COILED SPRING",
    ico: "fa-gears",
    desc: "Lunge attack range +15%.",
  },
  {
    id: "shattered_glass",
    name: "SHATTERED GLASS",
    ico: "fa-shield-virus",
    desc: "Survivors in your terror radius repair 8% slower.",
  },
  {
    id: "chain_mail",
    name: "CHAIN MAIL",
    ico: "fa-shield-halved",
    desc: "Lunge recovery 20% faster.",
  },
  {
    id: "spiked_boots",
    name: "SPIKED BOOTS",
    ico: "fa-shoe-prints",
    desc: "Hits cause bleed: survivor loses 2% health/s for 5s.",
  },
  {
    id: "wolfs_tooth",
    name: "WOLF'S TOOTH",
    ico: "fa-tooth",
    desc: "Bloodlust builds 50% faster.",
  },
  {
    id: "crow_feather",
    name: "CROW FEATHER",
    ico: "fa-feather",
    desc: "Survivor vault speed -15%.",
  },
  { id: "leather_gloves", name: "LEATHER GLOVES", ico: "fa-hand", desc: "Grab range +10%." },
  { id: "iron_buckle", name: "IRON BUCKLE", ico: "fa-circle-dot", desc: "Carry speed +10%." },
  {
    id: "broken_watch",
    name: "BROKEN WATCH",
    ico: "fa-clock",
    desc: "Survivor skill check zones -20% smaller.",
  },
  { id: "wolf_pelt", name: "WOLF PELT", ico: "fa-paw", desc: "Bloodlust duration +50%." },
];

export const SURVIVOR_PERKS: SurvivorPerk[] = [
  {
    id: "sprint_burst",
    name: "SPRINT BURST",
    ico: "fa-bolt",
    desc: "Sprint for 3s when starting a run. 40s cooldown.",
    cd: 1,
    cdm: 40,
  },
  {
    id: "dead_hard",
    name: "DEAD HARD",
    ico: "fa-shield-halved",
    desc: "Press SHIFT mid-sprint to dodge the next hit. 30s cooldown.",
    cd: 1,
    cdm: 30,
  },
  {
    id: "self_care",
    name: "SELF-CARE",
    ico: "fa-kit-medical",
    desc: "Heal yourself without a medkit at 50% speed.",
  },
  {
    id: "adrenaline",
    name: "ADRENALINE",
    ico: "fa-heart-pulse",
    desc: "When gates are powered, heal 1 health state and sprint 5s.",
  },
  {
    id: "spine_chill",
    name: "SPINE CHILL",
    ico: "fa-eye",
    desc: "Sense the hunter within 1.8x terror radius.",
  },
  { id: "botany", name: "BOTANY KNOWLEDGE", ico: "fa-leaf", desc: "Healing speed +33%." },
  {
    id: "hope",
    name: "HOPE",
    ico: "fa-dove",
    desc: "+7% movement speed when gates are powered.",
  },
  {
    id: "unbreakable",
    name: "UNBREAKABLE",
    ico: "fa-shield",
    desc: "Recover from the downed state once per trial at 100%.",
  },
  {
    id: "decisive",
    name: "DECISIVE STRIKE",
    ico: "fa-knife",
    desc: "If grabbed, stab free instantly. 40s cooldown.",
    cd: 1,
    cdm: 40,
  },
  {
    id: "iron_will",
    name: "IRON WILL",
    ico: "fa-volume-xmark",
    desc: "No blood trails when injured. Grunts suppressed.",
  },
  {
    id: "resilience",
    name: "RESILIENCE",
    ico: "fa-mountain",
    desc: "Action speed +9% while injured or downed.",
  },
  {
    id: "kindred",
    name: "KINDRED",
    ico: "fa-people-group",
    desc: "See all allies through walls when one is shackled.",
  },
  {
    id: "borrowed_time",
    name: "BORROWED TIME",
    ico: "fa-clock",
    desc: "Unshackled survivor gains Endurance for 12s. 40s cooldown.",
    cd: 1,
    cdm: 40,
  },
  {
    id: "lithe",
    name: "LITHE",
    ico: "fa-wind",
    desc: "Vaulting triggers a 3s sprint. 40s cooldown.",
    cd: 1,
    cdm: 40,
  },
  {
    id: "smash_hit",
    name: "SMASH HIT",
    ico: "fa-fist-raised",
    desc: "Stunning the hunter with a pallet gives +10% speed for 10s.",
    st: 1,
    ms: 4,
  },
  {
    id: "head_on",
    name: "HEAD ON",
    ico: "fa-door-closed",
    desc: "In a locker, hunter opening stuns them 3s. 30s cooldown.",
    cd: 1,
    cdm: 30,
  },
  {
    id: "quick_quiet",
    name: "QUICK & QUIET",
    ico: "fa-volume-low",
    desc: "Vaulting and lockers are 50% faster and silent.",
  },
  {
    id: "urban_evasion",
    name: "URBAN EVASION",
    ico: "fa-shoe-prints",
    desc: "Walking speed increased by 20%.",
  },
  {
    id: "wake_up",
    name: "WAKE UP",
    ico: "fa-door-open",
    desc: "See gate auras. Gate opening +10% faster.",
  },
  {
    id: "left_behind",
    name: "LEFT BEHIND",
    ico: "fa-person-walking-arrow-right",
    desc: "Last survivor: hatch aura revealed within 75m.",
  },
  {
    id: "no_one_left",
    name: "NO ONE LEFT BEHIND",
    ico: "fa-users",
    desc: "When gates powered, all alive survivors gain +5% speed.",
  },
  {
    id: "solidarity",
    name: "SOLIDARITY",
    ico: "fa-hand-holding-heart",
    desc: "Healing others heals you for 50% of the progress.",
  },
  {
    id: "inner_strength",
    name: "INNER STRENGTH",
    ico: "fa-heart-circle-plus",
    desc: "After being rescued, auto-heal 1 health state. 60s cooldown.",
    cd: 1,
    cdm: 60,
  },
  {
    id: "breaker",
    name: "BREAKER",
    ico: "fa-bolt-lightning",
    desc: "Rushed vaults give a 2s speed boost.",
    st: 1,
    ms: 3,
  },
  {
    id: "soul_guard",
    name: "SOUL GUARD",
    ico: "fa-shield-heart",
    desc: "After being unshackled, gain Endurance for 8s. 40s cooldown.",
    cd: 1,
    cdm: 40,
  },
  {
    id: "up_the_ante",
    name: "UP THE ANTE",
    ico: "fa-dice",
    desc: "Skill check success zones +15% wider. Luck +3% per alive ally.",
  },
  {
    id: "proove_thyself",
    name: "PROVE THYSELF",
    ico: "fa-users",
    desc: "Ritual speed +15% when working within 4m of an ally.",
  },
  {
    id: "wglf",
    name: "WE'RE GONNA LIVE FOREVER",
    ico: "fa-heart",
    desc: "After unshackling an ally, gain +25% healing speed for 30s.",
    cd: 1,
    cdm: 30,
    st: 1,
    ms: 3,
  },
  {
    id: "object_obsession",
    name: "OBJECT OF OBSESSION",
    ico: "fa-eye",
    desc: "See the hunter's aura when they see yours. Reverses tracking.",
  },
  {
    id: "second_wind",
    name: "SECOND WIND",
    ico: "fa-heart-circle-bolt",
    desc: "After being healed, auto-heal from injured to healthy over 20s. 60s cooldown.",
    cd: 1,
    cdm: 60,
  },
  {
    id: "saboteur",
    name: "SABOTEUR",
    ico: "fa-screwdriver-wrench",
    desc: "See shackle pole auras. Sabotaging a pole takes 8s. 90s cooldown.",
    cd: 1,
    cdm: 90,
  },
  {
    id: "mettle_of_man",
    name: "METTLE OF MAN",
    ico: "fa-shield-halved",
    desc: "After taking 3 protection hits, gain Endurance for 15s. 60s cooldown.",
    cd: 1,
    cdm: 60,
    st: 1,
    ms: 3,
  },
  {
    id: "power_struggle",
    name: "POWER STRUGGLE",
    ico: "fa-fist-raised",
    desc: "While being carried near a pallet, drop it to stun the hunter. 60s cooldown.",
    cd: 1,
    cdm: 60,
  },
];

export const SURV_NAMES = ["MARLOWE", "ODETTE", "KESTREL", "VANCE"];

export type SurvLoadout = { perks: string[] };

export const defaultKillerLoadout: Loadout = {
  archetype: "warden",
  perks: ["hex_ruin", "iron_grip", "corrupt", "no_way_out"],
  addons: ["razor_edge", "rust_chains"],
};

export const defaultSurvLoadout: SurvLoadout = {
  perks: ["sprint_burst", "self_care", "spine_chill", "adrenaline"],
};

export function perkById(id: string): KillerPerk | undefined {
  return KILLER_PERKS.find((p) => p.id === id);
}

export function addonById(id: string): KillerAddon | undefined {
  return KILLER_ADDONS.find((a) => a.id === id);
}

export function sPerkById(id: string): SurvivorPerk | undefined {
  return SURVIVOR_PERKS.find((p) => p.id === id);
}

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function randInt(min: number, max: number): number {
  return Math.floor(rand(min, max + 1));
}

export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export const ITEM_MAX_CHARGES: Record<string, number> = {
  medkit: 8,
  toolbox: 12,
  flashlight: 10,
  key: 1,
  map: 20,
  firecracker: 1,
};

export function itemMaxCharges(id: string): number {
  return ITEM_MAX_CHARGES[id] || 1;
}

export const SURV_ITEMS: SurvivorItem[] = [
  {
    id: "medkit",
    name: "MED KIT",
    ico: "fa-kit-medical",
    desc: "Heal yourself or allies. 8 charges. +25% healing speed.",
  },
  {
    id: "toolbox",
    name: "TOOLBOX",
    ico: "fa-screwdriver-wrench",
    desc: "Repair rituals faster. 12 charges. +15% repair speed.",
  },
  {
    id: "flashlight",
    name: "FLASHLIGHT",
    ico: "fa-lightbulb",
    desc: "Blind the hunter when aimed at their face. Burns out over time.",
  },
  {
    id: "key",
    name: "SKELETON KEY",
    ico: "fa-key",
    desc: "Opens the hatch without requiring it to be open. Single use.",
  },
  {
    id: "map",
    name: "MAP",
    ico: "fa-map",
    desc: "Reveals all ritual locations and gate positions on the map.",
  },
  {
    id: "firecracker",
    name: "FIRECRACKER",
    ico: "fa-fire-flame-simple",
    desc: "Stuns the hunter for 2s when thrown. Single use.",
  },
];

export function itemById(id: string): SurvivorItem | null {
  return SURV_ITEMS.find((item) => item.id === id) || null;
}
