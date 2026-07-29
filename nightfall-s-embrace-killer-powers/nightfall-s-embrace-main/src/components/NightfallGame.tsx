import { useEffect, useRef, useState, useCallback } from 'react';
import {
  type Mode,
  type Loadout,
  type GameState,
  cfg,
  ARCHETYPES,
  KILLER_PERKS,
  KILLER_ADDONS,
  SURVIVOR_PERKS,
  SURV_NAMES,
  defaultKillerLoadout,
  defaultSurvLoadout,
  perkById,
  addonById,
  sPerkById,
  startMatch,
  terrorR,
  attack,
  actionPrimary,
  dropSurvivor,
  tryExecute,
  executeTarget,
  updateHunterPlayer,
  updateHunterAI,
  updateSurvivorPlayer,
  updateSurvivorAI,
  survInteract,
  survSkillCheckPress,
  updateSkillCheck,
  checkPower,
  checkEnd,
  tickEffects,
  draw,
  _setDrawCtx,
  getPromptText,
  logline,
  updatePerkStates,
  getPerkState,
  SURV_ITEMS,
  itemById,
  useItem,
  itemMaxCharges,
  statusInfo,
  FRAGMITE_GOAL,
  spawnFragmites,
  grantFragmiteBoon,
  addEffect,
  updateArchetype,
  initArchetypeState,
  isStalked,
  wardenCharged,
  chorusLungeRange,
  CHORUS_MAX_CHARGES,
  SHADOW_VANISH_DUR,
  HOLLOW_STALK_TIME,
  hazardsActive,
} from '@/game';
import {
  initAudio,
  setHeartbeat,
  startChaseMusic,
  stopChaseMusic,
  stopAllAudio,
  sfxHit,
  sfxPalletStun,
  sfxVault,
  sfxShackle,
  sfxHatch,
  sfxCollapse,
  sfxLocker,
} from '@/game/audio';

type Screen = 'title' | 'killer-loadout' | 'survivor-loadout' | 'game';

interface EndStats {
  title: string;
  className: string;
  body: string;
}

export default function NightfallGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skillCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const Gref = useRef<GameState | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const mouseRef = useRef({ x: 0, y: 0 });
  const runningRef = useRef(false);
  const pausedRef = useRef(false);
  const lastTRef = useRef(0);
  const killerPerksActiveRef = useRef<string[]>([]);
  const killerAddonsActiveRef = useRef<string[]>([]);
  const survPerksActiveRef = useRef<string[]>([]);
  const [survItem, setSurvItem] = useState<string>('');

  const [screen, setScreen] = useState<Screen>('title');
  const [killerLoadout, setKillerLoadout] = useState<Loadout>(defaultKillerLoadout);
  const [survLoadout, setSurvLoadout] = useState<{ perks: string[] }>(defaultSurvLoadout);
  const [loadWarn, setLoadWarn] = useState('');
  const [survLoadWarn, setSurvLoadWarn] = useState('');

  // Live HUD state (ticked each frame via rAF)
  const [hud, setHud] = useState({
    rituals: 5,
    alive: 4,
    kills: 0,
    terror: '24m',
    killLbl: 'KILLS',
    prompt: '',
    execVisible: false,
    survivors: [] as { name: string; stacks: number; state: string; recentlyFreed: number; isPlayer: boolean }[],
    health: 'HEALTHY',
    healthClass: 'val health-healthy',
    stamina: 100,
    scActive: false,
    chase: false,
    perkStates: {} as Record<string, { stacks: number; cd: number; cdMax: number }>,
    item: null as null | { id: string; charges: number; max: number; active: boolean; buff: string },
    action: null as null | { label: string; pct: number; icon: string; frozen: boolean },
    effects: [] as { type: string; timer: number }[],
    fragmites: 0,
    harvest: null as null | { stacks: number; frenzy: number },
    power: null as null | {
      id: string;
      name: string;
      ico: string;
      ready: number;
      max: number;
      label: string;
      active?: number;
    },
  });
  const [logs, setLogs] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [cheatOpen, setCheatOpen] = useState(false);
  const [cheats, setCheats] = useState({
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
  });
  const [endStats, setEndStats] = useState<EndStats | null>(null);
  const [, force] = useState(0);
  const audioPrevRef = useRef<{
    hitFlash: number[];
    stunTimer: number;
    survVault: number[];
    hunterVault: number;
    shackled: boolean[];
    inLocker: boolean[];
    hatchOpen: boolean;
    collapse: boolean;
    chase: boolean;
  }>({ hitFlash: [], stunTimer: 0, survVault: [], hunterVault: 0, shackled: [], inLocker: [], hatchOpen: false, collapse: false, chase: false });
  // ── Loadout helpers ──
  const warnKiller = useCallback((t: string) => {
    setLoadWarn(t);
    setTimeout(() => setLoadWarn(''), 2600);
  }, []);
  const warnSurv = useCallback((t: string) => {
    setSurvLoadWarn(t);
    setTimeout(() => setSurvLoadWarn(''), 2600);
  }, []);

  function toggleKillerPerk(id: string) {
    setKillerLoadout((lo) => {
      const i = lo.perks.indexOf(id);
      if (i >= 0) return { ...lo, perks: lo.perks.filter((p) => p !== id) };
      if (lo.perks.length >= 4) {
        warnKiller('Perk slots full — unequip one first.');
        return lo;
      }
      return { ...lo, perks: [...lo.perks, id] };
    });
  }
  function toggleKillerAddon(id: string) {
    setKillerLoadout((lo) => {
      const i = lo.addons.indexOf(id);
      if (i >= 0) return { ...lo, addons: lo.addons.filter((a) => a !== id) };
      if (lo.addons.length >= 2) {
        warnKiller('Add-on slots full — unequip one first.');
        return lo;
      }
      return { ...lo, addons: [...lo.addons, id] };
    });
  }
  function toggleSurvPerk(id: string) {
    setSurvLoadout((lo) => {
      const i = lo.perks.indexOf(id);
      if (i >= 0) return { perks: lo.perks.filter((p) => p !== id) };
      if (lo.perks.length >= 4) {
        warnSurv('Perk slots full — unequip one first.');
        return lo;
      }
      return { perks: [...lo.perks, id] };
    });
  }

  // ── Canvas sizing ──
  useEffect(() => {
    function resize() {
      const cv = canvasRef.current;
      if (!cv) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth, vh = window.innerHeight;
      cv.width = vw * dpr;
      cv.height = vh * dpr;
      cv.style.width = vw + 'px';
      cv.style.height = vh + 'px';
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        _setDrawCtx(ctx);
      }
    }
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // ── Input ──
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (!runningRef.current) return;
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (k === '`' || k === 'f1') {
        e.preventDefault();
        setCheatOpen((v) => !v);
        return;
      }
      if (k === 'tab' || k === 'escape') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (pausedRef.current) return;
      const G = Gref.current;
      if (!G) return;
      if (G.mode === 'killer') {
        if (k === 'e') actionPrimary(G);
        if (k === 'f') dropSurvivor(G, true);
        if (k === 'q') tryExecute(G);
      } else {
        if (k === 'e') {
          e.preventDefault();
          survInteract(G, survPerksActiveRef.current);
        }
        if (k === 'q') {
          e.preventDefault();
          useItem(G, survPerksActiveRef.current);
        }
        if (k === ' ') {
          e.preventDefault();
          survSkillCheckPress(G);
        }
      }
    }
    function keyup(e: KeyboardEvent) {
      if (runningRef.current) keysRef.current[e.key.toLowerCase()] = false;
    }
    function mousemove(e: MouseEvent) {
      if (runningRef.current) {
        mouseRef.current.x = e.clientX;
        mouseRef.current.y = e.clientY;
      }
    }
    function mousedown(e: MouseEvent) {
      if (!runningRef.current || pausedRef.current) return;
      const G = Gref.current;
      if (G && G.mode === 'killer' && e.button === 0) attack(G, keysRef.current['shift']);
    }
    function contextmenu(e: Event) {
      if (runningRef.current) e.preventDefault();
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    const cv = canvasRef.current;
    cv?.addEventListener('mousemove', mousemove);
    cv?.addEventListener('mousedown', mousedown);
    cv?.addEventListener('contextmenu', contextmenu);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      cv?.removeEventListener('mousemove', mousemove);
      cv?.removeEventListener('mousedown', mousedown);
      cv?.removeEventListener('contextmenu', contextmenu);
    };
  }, []);

  function togglePause() {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    if (!pausedRef.current) lastTRef.current = performance.now();
  }
  function resumeGame() {
    pausedRef.current = false;
    setPaused(false);
    lastTRef.current = performance.now();
  }

  // ── Start match ──
  function beginMatch(mode: Mode) {
    const activeKillerPerks = mode === 'killer' ? killerLoadout.perks.slice(0, 4) : [];
    const activeKillerAddons = mode === 'killer' ? killerLoadout.addons.slice(0, 2) : [];
    const activeSurvPerks = mode === 'survivor' ? survLoadout.perks.slice(0, 4) : [];
    killerPerksActiveRef.current = activeKillerPerks;
    killerAddonsActiveRef.current = activeKillerAddons;
    survPerksActiveRef.current = activeSurvPerks;

    const G = startMatch({ mode, killerLoadout, survLoadout }, activeKillerPerks, activeKillerAddons, activeSurvPerks);
    initArchetypeState(G);
    if (mode === 'survivor' && survItem) {
      G.activeItem = survItem;
      G.itemCharges = survItem === 'medkit' ? 8 : survItem === 'toolbox' ? 12 : survItem === 'firecracker' ? 1 : survItem === 'key' ? 1 : 99;
    }
    Gref.current = G;
    setScreen('game');
    setEndStats(null);
    setPaused(false);
    pausedRef.current = false;
    runningRef.current = true;
    lastTRef.current = performance.now();
    setLogs([]);
    initAudio();
    rafRef.current = requestAnimationFrame(loop);
  }

  function quitGame() {
    runningRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stopAllAudio();
    Gref.current = null;
    setScreen('title');
  }

  // ── Main loop ──
  function loop(now: number) {
    if (!runningRef.current) return;
    const G = Gref.current;
    const cv = canvasRef.current;
    if (!G || !cv) {
      rafRef.current = requestAnimationFrame(loop);
      return;
    }
    let dt = (now - lastTRef.current) / 1000;
    lastTRef.current = now;
    if (dt > 0.05) dt = 0.05;

    const ctx = cv.getContext('2d');
    if (!ctx) {
      rafRef.current = requestAnimationFrame(loop);
      return;
    }
    _setDrawCtx(ctx);

    if (!pausedRef.current) {
      G.t += dt;
      if (G.corruptTimer > 0) {
        G.corruptTimer -= dt;
        G.rituals.forEach((r) => {
          if (r.blocked > 0) r.blocked -= dt;
        });
        if (G.corruptTimer <= 0) logline(G, 'CORRUPT INTERVENTION expired');
      }
      if (G.gatesPowered && G.gateBar > 0) {
        G.gateBar -= dt;
        if (G.gateBar <= 0) logline(G, 'The gates are no longer barred');
      }
      const ruin = killerPerksActiveRef.current.includes('hex_ruin');
      G.rituals.forEach((r) => {
        if (!r.done && ruin && r.workers === 0 && r.prog > 0) r.prog = Math.max(0, r.prog - dt * 1.2);
        r.workers = 0;
      });

      const vw = window.innerWidth, vh = window.innerHeight;
      if (G.mode === 'killer') {
        updateHunterPlayer(dt, G, keysRef.current, mouseRef.current, vw, vh);
        G.survivors.forEach((s) => updateSurvivorAI(s, dt, G));
      } else {
        updateHunterAI(dt, G);
        G.survivors.forEach((s) => {
          if (s.isPlayer) {
            updateSurvivorPlayer(s, dt, G, keysRef.current, survPerksActiveRef.current);
            if (s.ritualTarget) updateSkillCheck(s, dt, G);
          } else {
            updateSurvivorAI(s, dt, G);
          }
        });
      }

      // Per-archetype mechanics (Warden zones, Hollow stalk, Chorus charges, Ravager rage, Shadow vanish).
      updateArchetype(G, dt);

      tickEffects(G, dt);
      updatePerkStates(G, dt);

      // ── Audio: detect state transitions and fire SFX ──
      const ap = audioPrevRef.current;
      G.survivors.forEach((s, i) => {
        if ((ap.hitFlash[i] || 0) === 0 && s.hitFlash > 0) sfxHit();
        if ((ap.survVault[i] || 0) === 0 && s.vaultCd > 0) sfxVault();
        if (!ap.shackled[i] && s.state === 'shackled') sfxShackle();
        if (!ap.inLocker[i] && !!s.inLocker) sfxLocker();
      });
      if (ap.stunTimer === 0 && G.hunter.stunTimer > 0) sfxPalletStun();
      if (ap.hunterVault === 0 && G.hunter.vaultCd > 0) sfxVault();
      if (!ap.hatchOpen && G.hatch.open) sfxHatch();
      if (!ap.collapse && G.collapseActive) sfxCollapse();
      const chasing =
        G.mode === 'survivor' &&
        G.hunter.aiState === 'chase' &&
        Math.hypot(G.survivors[0].x - G.hunter.x, G.survivors[0].y - G.hunter.y) < terrorR(G);
      if (chasing && !ap.chase) startChaseMusic();
      if (!chasing && ap.chase) stopChaseMusic();
      if (G.mode === 'survivor') {
        const d = Math.hypot(G.survivors[0].x - G.hunter.x, G.survivors[0].y - G.hunter.y);
        const tr = terrorR(G);
        const oblivious = G.survivors[0].effects.some((e) => e.type === 'oblivious' && e.timer > 0);
        setHeartbeat(!oblivious && d < tr ? Math.max(0, 1 - d / tr) : 0);
      } else {
        setHeartbeat(0);
      }
      audioPrevRef.current = {
        hitFlash: G.survivors.map((s) => s.hitFlash),
        stunTimer: G.hunter.stunTimer,
        survVault: G.survivors.map((s) => s.vaultCd),
        hunterVault: G.hunter.vaultCd,
        shackled: G.survivors.map((s) => s.state === 'shackled'),
        inLocker: G.survivors.map((s) => !!s.inLocker),
        hatchOpen: G.hatch.open,
        collapse: G.collapseActive,
        chase: chasing,
      };

      // End check
      if (G.ended) {
        finishMatch();
        return;
      }

      // HUD sync
      syncHud(G);
    }

    draw(G, ctx, window.innerWidth, window.innerHeight, killerPerksActiveRef.current, G.mode);

    // Skill check canvas
    if (G.mode === 'survivor') {
      const s = G.survivors[0];
      const sc = skillCanvasRef.current;
      if (sc) {
        if (s.scActive && s.ritualTarget) {
          sc.classList.add('on');
          drawSkillCheck(s, sc);
        } else {
          sc.classList.remove('on');
        }
      }
    }

    rafRef.current = requestAnimationFrame(loop);
  }

  // Aggregates the current killer archetype's power state for the HUD.
  function readArchetypePower(G: GameState) {
    if (G.mode !== 'killer') return null;
    const arch = ARCHETYPES.find((a) => a.id === G.archetypeId);
    if (!arch) return null;
    const h = G.hunter;
    switch (G.archetypeId) {
      case 'warden': {
        const stacks = Math.min(3, h.wardenStacks || 0);
        return {
          id: 'warden',
          name: arch.powerName,
          ico: arch.powerIco,
          ready: stacks,
          max: 3,
          label: stacks === 3 ? 'EMPOWERED' : stacks > 0 ? 'CHARGING' : 'READY',
        };
      }
      case 'hollow': {
        const stalked = (h.stalkReveal || []).filter((v) => v === 1).length;
        return {
          id: 'hollow',
          name: arch.powerName,
          ico: arch.powerIco,
          ready: stalked,
          max: 4,
          label: stalked > 0 ? stalked + ' STALKED' : 'HUNTING',
        };
      }
      case 'chorus': {
        return {
          id: 'chorus',
          name: arch.powerName,
          ico: arch.powerIco,
          ready: h.stingerCharges || 0,
          max: CHORUS_MAX_CHARGES,
          label: (h.stingerCharges || 0) > 0 ? 'READY' : 'CHARGING',
        };
      }
      case 'ravager': {
        const stacks = Math.min(4, h.rageStacks || 0);
        return {
          id: 'ravager',
          name: arch.powerName,
          ico: arch.powerIco,
          ready: stacks,
          max: 4,
          label: 'RAGE ' + stacks + '/4',
        };
      }
      case 'shadow': {
        return {
          id: 'shadow',
          name: arch.powerName,
          ico: arch.powerIco,
          ready: h.vanishCharge || 0,
          max: 1,
          label: h.vanishActive > 0 ? 'ACTIVE ' + h.vanishActive.toFixed(1) + 's' : h.vanishCharge ? 'ARMED' : 'CHARGING',
          active: h.vanishActive > 0 ? h.vanishActive : undefined,
        };
      }
      default:
        return null;
    }
  }

  function currentAction(G: GameState) {
    if (G.mode === 'survivor') {
      const s = G.survivors[0];
      if (s.healingSelf)
        return { label: 'HEALING YOURSELF', pct: s.healing || 0, icon: 'fa-kit-medical', frozen: false };
      if (s.healingOther)
        return {
          label: 'HEALING ' + s.healingOther.name.toUpperCase(),
          pct: s.healingOther._healProg || 0,
          icon: 'fa-hand-holding-medical',
          frozen: false,
        };
      if (s.unshackleTarget)
        return {
          label: 'UNHOOKING ' + s.unshackleTarget.name.toUpperCase(),
          pct: s.unshackleTarget.unProg || 0,
          icon: 'fa-link-slash',
          frozen: false,
        };
      if (s.ritualTarget)
        return {
          label: 'PERFORMING RITUAL',
          pct: s.ritualTarget.prog || 0,
          icon: 'fa-gears',
          frozen: !!s.scActive,
        };
      if (s.gateTarget)
        return { label: 'OPENING EXIT GATE', pct: s.gateTarget.prog || 0, icon: 'fa-door-open', frozen: false };
      if (s.state === 'downed')
        return { label: 'RECOVERING', pct: s.recover || 0, icon: 'fa-person-falling', frozen: false };
      if (s.state === 'carried')
        return { label: 'WRIGGLING FREE', pct: s.wiggle || 0, icon: 'fa-person-running', frozen: false };
      if (s.state === 'shackled')
        return { label: 'STRUGGLING ON THE SHACKLE', pct: s.struggle || 0, icon: 'fa-link', frozen: false };
      return null;
    }
    const h = G.hunter;
    if (h.exec) return { label: 'EXECUTING', pct: (h.exec.t / h.exec.dur) * 100, icon: 'fa-skull', frozen: false };
    if (G.hookAnim) return { label: 'SHACKLING SURVIVOR', pct: (G.hookAnim.t / 1.2) * 100, icon: 'fa-link', frozen: false };
    if (h.carrying)
      return { label: 'CARRYING ' + h.carrying.name.toUpperCase(), pct: 100 - (h.carrying.wiggle || 0), icon: 'fa-person-falling-burst', frozen: false };
    return null;
  }

  function syncHud(G: GameState) {
    const vw = window.innerWidth, vh = window.innerHeight;
    const execVis = G.mode === 'killer' && !!executeTarget(G) && !G.hunter.exec;
    const item = G.mode === 'survivor' && G.activeItem
      ? {
          id: G.activeItem as string,
          charges: G.itemCharges as number,
          max: itemMaxCharges(G.activeItem),
          active:
            (G.survivors[0].toolboxTimer || 0) > 0 ||
            (G.survivors[0].flashTimer || 0) > 0 ||
            (G.mapRevealTimer || 0) > 0 ||
            !!G.survivors[0].itemBoost,
          buff:
            (G.survivors[0].toolboxTimer || 0) > 0
              ? 'REPAIR +35% ' + Math.ceil(G.survivors[0].toolboxTimer) + 's'
              : (G.mapRevealTimer || 0) > 0
                ? 'REVEALED ' + Math.ceil(G.mapRevealTimer) + 's'
                : G.survivors[0].itemBoost
                  ? 'HEALING +90%'
                  : '',
        }
      : null;
    setHud({
      rituals: 5 - G.rituals.filter((r) => r.done).length,
      alive: G.survivors.filter((s) => s.state !== 'dead' && s.state !== 'escaped').length,
      kills: G.kills,
      terror: Math.round(terrorR(G) / 10) + 'm',
      killLbl: G.mode === 'killer' ? 'KILLS' : 'SACRIFICED',
      prompt: getPromptText(G, G.mode),
      execVisible: execVis,
      survivors: G.survivors.map((s) => ({
        name: s.isPlayer ? s.name + ' (YOU)' : s.name,
        stacks: s.stacks,
        state: s.state,
        recentlyFreed: s.recentlyFreedTimer,
        isPlayer: s.isPlayer,
      })),
      health: G.mode === 'survivor' ? G.survivors[0].state.toUpperCase() : 'HEALTHY',
      healthClass: 'val health-' + (G.mode === 'survivor' ? G.survivors[0].state : 'healthy'),
      stamina: G.mode === 'survivor' ? (G.survivors[0].stamina / cfg.survStaminaMax) * 100 : 100,
      scActive: G.mode === 'survivor' && G.survivors[0].scActive,
      perkStates: G.perkStates || {},
      item,
      action: currentAction(G),
      effects: (G.mode === 'survivor' ? G.survivors[0].effects : G.hunter.effects || []).map((e) => ({
        type: e.type,
        timer: e.timer,
      })),
      fragmites: G.mode === 'survivor' ? G.survivors[0].fragmites || 0 : 0,
      harvest:
        G.mode === 'killer' && G.archetypeId === 'harvester'
          ? { stacks: G.hunter.harvestStacks || 0, frenzy: G.hunter.frenzyTimer || 0 }
          : null,
      power: readArchetypePower(G),
      chase:
        G.mode === 'survivor' &&
        G.hunter.aiState === 'chase' &&
        Math.hypot(G.survivors[0].x - G.hunter.x, G.survivors[0].y - G.hunter.y) < terrorR(G),
    });
    if (G.logs.length) setLogs(G.logs.slice(0, 5).map((l) => l.t));
    force((n) => n + 1);
  }

  function drawSkillCheck(s: GameState['survivors'][number], sc: HTMLCanvasElement) {
    const scCtx = sc.getContext('2d');
    if (!scCtx) return;
    const cx = 130, cy = 130, R = 100;
    scCtx.clearRect(0, 0, 260, 260);
    scCtx.fillStyle = 'rgba(7,7,10,.65)';
    scCtx.beginPath();
    scCtx.arc(cx, cy, R + 18, 0, 6.29);
    scCtx.fill();
    scCtx.strokeStyle = '#1e2028';
    scCtx.lineWidth = 10;
    scCtx.beginPath();
    scCtx.arc(cx, cy, R, 0, 6.29);
    scCtx.stroke();
    const zs = s.scZone, ze = s.scZone + 0.35;
    scCtx.strokeStyle = '#e8b64c';
    scCtx.lineWidth = 14;
    scCtx.beginPath();
    scCtx.arc(cx, cy, R, zs, ze);
    scCtx.stroke();
    scCtx.strokeStyle = '#d9551f';
    scCtx.lineWidth = 14;
    scCtx.beginPath();
    scCtx.arc(cx, cy, R, zs + 0.07, ze - 0.07);
    scCtx.stroke();
    scCtx.strokeStyle = '#c9c2b6';
    scCtx.lineWidth = 4;
    scCtx.beginPath();
    scCtx.moveTo(cx, cy);
    scCtx.lineTo(cx + Math.cos(s.scAngle) * R, cy + Math.sin(s.scAngle) * R);
    scCtx.stroke();
    scCtx.fillStyle = '#c9c2b6';
    scCtx.beginPath();
    scCtx.arc(cx + Math.cos(s.scAngle) * R, cy + Math.sin(s.scAngle) * R, 7, 0, 6.29);
    scCtx.fill();
    scCtx.fillStyle = '#e8b64c';
    scCtx.font = '600 13px "IBM Plex Mono", monospace';
    scCtx.textAlign = 'center';
    scCtx.fillText('SPACE', cx, cy - 4);
    scCtx.fillStyle = '#dc1830';
    scCtx.font = '10px "IBM Plex Mono", monospace';
    scCtx.fillText('PROGRESS HALTED', cx, cy + 14);
  }

  function finishMatch() {
    const G = Gref.current;
    if (!G) return;
    runningRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stopAllAudio();
    let title: string, className: string, body: string;
    if (G.mode === 'killer') {
      const w = G.kills >= 3 ? 'SACRIFICE COMPLETE' : G.kills >= 2 ? 'THE HUNT ENDS' : 'THEY SLIPPED AWAY';
      title = w;
      className = 'ov-title';
      body = [
        ['Executed', String(G.kills - G.sacrifices)],
        ['Claimed by shackle', String(G.sacrifices)],
        ['Escaped', String(G.escapes)],
        ['Rituals completed', G.rituals.filter((r) => r.done).length + ' / 5'],
        ['Trial duration', Math.floor(G.t / 60) + 'm ' + Math.floor(G.t % 60) + 's'],
      ]
        .map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`)
        .join('');
    } else {
      const player = G.survivors[0];
      const survived = player.state === 'escaped';
      title = survived ? 'SURVIVED' : 'SACRIFICED';
      className = 'ov-title ' + (survived ? 'escaped' : 'dead');
      body = [
        ['Survived', survived ? 'YES' : 'NO'],
        ['Rituals completed', G.rituals.filter((r) => r.done).length + ' / 5'],
        ['Skill checks', String(G.matchStats.skillChecks)],
        ['Allies escaped', String(G.escapes)],
        ['Allies sacrificed', String(G.kills)],
        ['Trial duration', Math.floor(G.t / 60) + 'm ' + Math.floor(G.t % 60) + 's'],
      ]
        .map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`)
        .join('');
    }
    setEndStats({ title, className, body });
  }

  function goTitle() {
    runningRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    Gref.current = null;
    setEndStats(null);
    setScreen('title');
  }

  const showKiller = screen === 'killer-loadout';
  const showSurv = screen === 'survivor-loadout';
  const showGame = screen === 'game';
  const isSurvivorMode = Gref.current?.mode === 'survivor';

  useEffect(() => {
    const G = Gref.current as GameState | null;
    if (G) (G as any).cheats = { ...cheats };
  }, [cheats, showGame]);

  const cheatAction = useCallback((what: string) => {
    const G = Gref.current as any;
    if (!G) return;
    if (what === 'rituals') {
      G.rituals.forEach((r: any) => {
        ((r.prog = 100), (r.done = !0));
      });
      logline(G, 'CHEAT: all rituals complete');
    } else if (what === 'heal') {
      G.survivors.forEach((s: any) => {
        if (s.state !== 'dead' && s.state !== 'escaped') {
          ((s.state = 'healthy'), (s.deepWound = 0), (s.struggle = 0), (s.wiggle = 0), (s.recover = 0));
        }
      });
      ((G.hunter.carrying = null), (G.shackles || []).forEach((h: any) => (h.occupant = null)));
      logline(G, 'CHEAT: survivors restored');
    } else if (what === 'refill') {
      ((G.itemCharges = itemMaxCharges(G.activeItem)), logline(G, 'CHEAT: item refilled'));
    } else if (what === 'rifts') {
      (G.rifts || []).forEach((p: any) => ((p.severed = !1), (p.cd = 0)));
      logline(G, 'CHEAT: rift anchors restored');
    } else if (what === 'teleport') {
      ((G.hunter.x = G.w - G.hunter.x), (G.hunter.y = G.h - G.hunter.y), logline(G, 'CHEAT: killer displaced'));
    } else if (what === 'fragmiteBoon') {
      const target = G.mode === 'survivor' ? G.survivors[0] : G.survivors.find((x: any) => x.state !== 'dead');
      if (target) {
        target.fragmites = 4;
        grantFragmiteBoon(G, target);
      }
    } else if (what === 'respawnFragmites') {
      (G.fragmites || []).forEach((f: any) => ((f.taken = false), (f.respawn = 0)));
      if (!G.fragmites || !G.fragmites.length) spawnFragmites(G, 14, []);
      logline(G, 'CHEAT: fragmites respawned');
    } else if (what === 'frenzy') {
      G.hunter.harvestStacks = 0;
      G.hunter.frenzyTimer = 12;
      addEffect(G.hunter, 'frenzy', 12);
      logline(G, 'CHEAT: harvest frenzy');
    } else if (what === 'clearStatus') {
      G.survivors.forEach((x: any) => (x.effects = []));
      G.hunter.effects = [];
      logline(G, 'CHEAT: status effects cleared');
    } else if (what === 'endEscape') {
      G.survivors.forEach((s: any) => {
        if (s.state !== 'dead') s.state = 'escaped';
      });
      G.ended = !0;
    } else if (what === 'endKill') {
      G.survivors.forEach((s: any) => (s.state = 'dead'));
      G.ended = !0;
    }
  }, []);

  return (
    <>
      <div className={hud.chase ? 'chase' : ''} id="vignette" />
      <div id="redflash" />

      <canvas ref={canvasRef} id="game-canvas" style={{ display: showGame ? 'block' : 'none' }} />

      {/* Title screen */}
      {screen === 'title' && (
        <div className="screen on" id="title-screen">
          <div className="title-main">NIGHTFALL</div>
          <div className="title-sub">TRIALS</div>
          <div className="mode-btns">
            <div className="mode-btn killer" onClick={() => setScreen('killer-loadout')}>
              <div className="mb-ico"><i className="fa-solid fa-gavel" /></div>
              <div className="mb-title">KILLER</div>
              <div className="mb-desc">Hunt, shackle, and execute trespassers before they complete their rituals and escape.</div>
            </div>
            <div className="mode-btn survivor" onClick={() => setScreen('survivor-loadout')}>
              <div className="mb-ico"><i className="fa-solid fa-person-running" /></div>
              <div className="mb-title">SURVIVOR</div>
              <div className="mb-desc">Complete rituals, rescue allies, and escape through the gates before the hunter claims you.</div>
            </div>
          </div>
        </div>
      )}

      {/* Killer loadout */}
      {showKiller && (
        <div className="screen on" id="killer-loadout">
          <div className="loadout-wrap">
            <div className="loadout-title">KILLER LOADOUT</div>
            <div className="loadout-section">
              <h3>Archetype</h3>
              <div className="cardgrid" id="archGrid">
                {ARCHETYPES.map((a) => (
                  <div
                    key={a.id}
                    className={'cardsel' + (killerLoadout.archetype === a.id ? ' sel' : '')}
                    onClick={() => setKillerLoadout((lo) => ({ ...lo, archetype: a.id }))}
                  >
                    <div className="nm"><i className={'fa-solid ' + a.ico} style={{ marginRight: '.5rem', color: 'var(--rust)' }} />{a.name}</div>
                    <div className="ds">{a.desc}</div>
                    <div className="ds" style={{ marginTop: '.5rem', color: 'var(--ember)', fontSize: '.72rem' }}>
                      <i className={'fa-solid ' + a.powerIco} style={{ marginRight: '.35rem' }} />
                      <b>{a.powerName}</b> — {a.powerDesc}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="loadout-section">
              <h3>Perks <span style={{ color: 'var(--gold)' }}>{killerLoadout.perks.length} / 4</span></h3>
              <div className="cardgrid" id="perkGrid">
                {KILLER_PERKS.map((p) => {
                  const on = killerLoadout.perks.includes(p.id);
                  return (
                    <div key={p.id} className={'cardsel' + (on ? ' sel' : '')} onClick={() => toggleKillerPerk(p.id)}>
                      <div className="nm"><i className={'fa-solid ' + p.ico} style={{ marginRight: '.5rem', color: 'var(--gold)' }} />{p.name}</div>
                      <div className="ds">{p.desc}</div>
                      {on && <div className="tag">EQUIPPED</div>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="loadout-section">
              <h3>Add-ons <span style={{ color: 'var(--ember)' }}>{killerLoadout.addons.length} / 2</span></h3>
              <div className="cardgrid" id="addonGrid">
                {KILLER_ADDONS.map((a) => {
                  const on = killerLoadout.addons.includes(a.id);
                  return (
                    <div key={a.id} className={'cardsel' + (on ? ' sel' : '')} onClick={() => toggleKillerAddon(a.id)}>
                      <div className="nm"><i className={'fa-solid ' + a.ico} style={{ marginRight: '.5rem', color: 'var(--ember)' }} />{a.name}</div>
                      <div className="ds">{a.desc}</div>
                      {on && <div className="tag">EQUIPPED</div>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="loadWarn" id="loadWarn">{loadWarn}</div>
            <div className="btn-row">
              <button className="btn" onClick={goTitle}>BACK</button>
              <button className="btn primary" onClick={() => beginMatch('killer')}>BEGIN TRIAL</button>
            </div>
          </div>
        </div>
      )}

      {/* Survivor loadout */}
      {showSurv && (
        <div className="screen on" id="survivor-loadout">
          <div className="loadout-wrap">
            <div className="loadout-title">SURVIVOR LOADOUT</div>
            <div className="loadout-section">
              <h3>Perks <span style={{ color: 'var(--gold)' }}>{survLoadout.perks.length} / 4</span></h3>
              <div className="cardgrid" id="survPerkGrid">
                {SURVIVOR_PERKS.map((p) => {
                  const on = survLoadout.perks.includes(p.id);
                  return (
                    <div key={p.id} className={'cardsel' + (on ? ' sel' : '')} onClick={() => toggleSurvPerk(p.id)}>
                      <div className="nm"><i className={'fa-solid ' + p.ico} style={{ marginRight: '.5rem', color: 'var(--green)' }} />{p.name}</div>
                      <div className="ds">{p.desc}</div>
                      {on && <div className="tag">EQUIPPED</div>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="loadout-section">
              <h3>Item <span style={{ color: 'var(--green)' }}>{survItem ? '1' : '0'} / 1</span></h3>
              <div className="cardgrid" id="itemGrid">
                {SURV_ITEMS.map((it) => {
                  const on = survItem === it.id;
                  return (
                    <div key={it.id} className={'cardsel' + (on ? ' sel' : '')} onClick={() => setSurvItem((cur) => cur === it.id ? '' : it.id)}>
                      <div className="nm"><i className={'fa-solid ' + it.ico} style={{ marginRight: '.5rem', color: 'var(--green)' }} />{it.name}</div>
                      <div className="ds">{it.desc}</div>
                      {on && <div className="tag">EQUIPPED</div>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="loadWarn" id="survLoadWarn">{survLoadWarn}</div>
            <div className="btn-row">
              <button className="btn" onClick={goTitle}>BACK</button>
              <button className="btn primary" onClick={() => beginMatch('survivor')}>BEGIN TRIAL</button>
            </div>
            <div className="hint">
              WASD — Move &nbsp; SHIFT — Sprint &nbsp; E — Interact (rituals, heal, unshackle, gates) &nbsp; SPACE — Skill Check<br />
              Survive, complete 5 rituals, open a gate, and escape.
            </div>
          </div>
        </div>
      )}

      {/* Game HUD */}
      {showGame && (
        <div id="game-hud" className="on">
          <div className="hud-top">
            <div className="hud-stat"><div className="lbl">RITUALS</div><div className="val" id="hRit">{hud.rituals}</div></div>
            <div className="hud-stat"><div className="lbl">ALIVE</div><div className="val good" id="hAlive">{hud.alive}</div></div>
            <div className="hud-stat"><div className="lbl" id="hKillLbl">{hud.killLbl}</div><div className="val danger" id="hKills">{hud.kills}</div></div>
            <div className="hud-stat"><div className="lbl">TERROR</div><div className="val" id="hTerror">{hud.terror}</div></div>
          </div>

          {/* status effects */}
          {hud.effects.length > 0 && (
            <div id="statusbar">
              {hud.effects.map((e, i) => {
                const info = statusInfo(e.type);
                return (
                  <div
                    key={e.type + i}
                    className={'status-chip ' + (info.good ? 'good' : 'bad')}
                    style={{ borderColor: info.color, color: info.color }}
                  >
                    <i className={'fa-solid ' + info.ico} />
                    <span className="status-name">{info.name}</span>
                    {e.timer < 900 && <span className="status-timer">{Math.ceil(e.timer)}s</span>}
                    <div className="status-tip"><b>{info.name}</b><br />{info.desc}</div>
                  </div>
                );
              })}
            </div>
          )}

          {/* fragmite tracker */}
          {isSurvivorMode && (
            <div id="fragmite-tracker">
              <div className="frag-lbl">FRAGMITES</div>
              <div className="frag-pips">
                {Array.from({ length: FRAGMITE_GOAL }).map((_, i) => (
                  <span key={i} className={'frag-pip' + (i < hud.fragmites ? ' on' : '')} />
                ))}
              </div>
            </div>
          )}
          {hud.harvest && (
            <div id="fragmite-tracker" className={hud.harvest.frenzy > 0 ? 'frenzy' : ''}>
              <div className="frag-lbl">
                {hud.harvest.frenzy > 0 ? 'FRENZY ' + Math.ceil(hud.harvest.frenzy) + 's' : 'HARVEST'}
              </div>
              <div className="frag-pips">
                {Array.from({ length: FRAGMITE_GOAL }).map((_, i) => (
                  <span key={i} className={'frag-pip' + (i < hud.harvest!.stacks ? ' on' : '')} />
                ))}
              </div>
            </div>
          )}

          {/* perk diamonds */}
          <div id="perkdiamonds">
            {(isSurvivorMode ? survPerksActiveRef.current : killerPerksActiveRef.current).map((id, i) => {
              const p = isSurvivorMode ? sPerkById(id) : perkById(id);
              const ps = hud.perkStates ? hud.perkStates[id] : null;
              const cdPct = ps && ps.cdMax > 0 ? (ps.cd / ps.cdMax) * 100 : 0;
              const onCooldown = ps && ps.cd > 0;
              const stacks = ps ? ps.stacks : 0;
              if (!p) return (
                <div key={i} className="diamond empty">
                  <div className="diamond-shape"><i className="fa-regular fa-circle" style={{ opacity: '.3' }} /></div>
                </div>
              );
              return (
                <div key={i} className={'diamond' + (onCooldown ? ' on-cooldown' : '') + (!onCooldown && stacks > 0 ? ' charged' : '')}>
                  <div className="diamond-shape">
                    <i className={'fa-solid ' + p.ico} />
                    {onCooldown && <div className="diamond-cd" style={{ height: cdPct + '%' }} />}
                    {onCooldown && <div className="diamond-cd-num">{Math.ceil(ps!.cd)}</div>}
                    {stacks > 0 && <div className="diamond-stacks">{stacks}</div>}
                    <div className="diamond-tip"><b style={{ color: 'var(--gold)' }}>{p.name}</b>{stacks > 0 && <span className="diamond-tip-stacks"> &middot; {stacks} stack{stacks > 1 ? 's' : ''}</span>}<br />{p.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
          {/* addon diamonds */}
          {!isSurvivorMode && (
            <div id="addondiamonds">
              {killerAddonsActiveRef.current.map((id, i) => {
                const a = addonById(id);
                if (!a) return (
                  <div key={i} className="diamond empty small">
                    <div className="diamond-shape"><i className="fa-regular fa-circle" style={{ opacity: '.3' }} /></div>
                  </div>
                );
                return (
                  <div key={i} className="diamond small">
                    <div className="diamond-shape">
                      <i className={'fa-solid ' + a.ico} />
                      <div className="diamond-tip"><b style={{ color: 'var(--ember)' }}>{a.name}</b><br />{a.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* archetype power card */}
          {!isSurvivorMode && hud.power && (
            <div id="arch-power" className={hud.power.id}>
              <div className="ap-header">
                <i className={'fa-solid ' + hud.power.ico} />
                <span className="ap-name">{hud.power.name}</span>
                <span className={'ap-status' + (hud.power.ready >= hud.power.max ? ' ready' : '')}>{hud.power.label}</span>
              </div>
              <div className="ap-pips">
                {Array.from({ length: hud.power.max }).map((_, i) => (
                  <span key={i} className={'ap-pip' + (i < hud.power!.ready ? ' on' : '')} />
                ))}
              </div>
            </div>
          )}

          {/* objective rows */}
          <div id="objrows">
            {hud.survivors.map((s, i) => {
              const col =
                s.state === 'dead' ? '#5b5750' :
                s.state === 'escaped' ? '#3c5c46' :
                s.state === 'downed' ? '#b3122a' :
                s.state === 'shackled' ? '#e8b64c' :
                s.state === 'carried' ? '#e8b64c' : '#c9c2b6';
              const rf = s.recentlyFreed > 0 ? ` <span style="color:var(--gold)">FREED ${Math.ceil(s.recentlyFreed)}s</span>` : '';
              return (
                <div key={i} className="obj" dangerouslySetInnerHTML={{ __html: `<span style="color:${col}">${s.name}</span><b>${s.stacks}/${cfg.captureThreshold}${rf}</b>` }} />
              );
            })}
          </div>

          <div id="prompt" dangerouslySetInnerHTML={{ __html: hud.prompt }} />
          {hud.execVisible && <div id="execPrompt" style={{ display: 'block' }}>Q — EXECUTE</div>}

          <div id="log">
            {logs.map((l, i) => (
              <div key={i} className="logl">{l}</div>
            ))}
          </div>

          {isSurvivorMode && (
            <div id="surv-hud" className="on">
              <div className="surv-stat"><div className="lbl">HEALTH</div><div className={hud.healthClass} id="surv-health">{hud.health}</div></div>
              <div className="surv-stat"><div className="lbl">STAMINA</div><div id="stamina-bar"><div id="stamina-fill" style={{ width: hud.stamina + '%' }} /></div></div>
            </div>
          )}

          {hud.action && (
            <div id="action-progress">
              <div className="ap-row">
                <i className={'fa-solid ' + hud.action.icon + ' ap-icon' + (hud.action.frozen ? ' frozen' : '')} />
                <span className="ap-label">{hud.action.label}</span>
                <span className="ap-pct">{Math.floor(hud.action.pct)}%</span>
              </div>
              <div className={'ap-bar' + (hud.action.frozen ? ' frozen' : '')}>
                <div className="ap-fill" style={{ width: Math.max(0, Math.min(100, hud.action.pct)) + '%' }} />
              </div>
              {hud.action.frozen && <div className="ap-frozen-note">SKILL CHECK — PROGRESS HALTED</div>}
            </div>
          )}

          {isSurvivorMode && hud.item && (
            <div id="item-slot">
              <div
                className={
                  'item-frame' +
                  (hud.item.charges <= 0 && !cheats.infCharges ? ' depleted' : '') +
                  (hud.item.active ? ' active' : '')
                }
              >
                <span className="item-key">Q</span>
                <i className={'fa-solid ' + (itemById(hud.item.id)?.ico || 'fa-box')} />
              </div>
              <div className="item-charges">
                {Array.from({ length: hud.item.max }).map((_, i) => {
                  const filled = i < (hud.item?.charges ?? 0);
                  return <span key={i} className={'charge-pip' + (filled ? '' : ' spent')} />;
                })}
              </div>
              <div className="item-name">{itemById(hud.item.id)?.name}</div>
              {hud.item.buff && <div className="item-buff">{hud.item.buff}</div>}
            </div>
          )}
          {isSurvivorMode && !hud.item && (
            <div id="item-slot">
              <div className="item-frame empty">
                <i className="fa-regular fa-square" />
              </div>
              <div className="item-name">NO ITEM</div>
            </div>
          )}

          <div id="cheat-hint">` — CHEATS</div>

          <canvas ref={skillCanvasRef} id="skill-check" width={260} height={260} className={hud.scActive ? 'on' : ''} />
        </div>
      )}

      {/* Pause overlay */}
      {showGame && paused && (
        <>
        </>
      )}

      {showGame && cheatOpen && (
        <div id="cheat-menu">
          <div className="cheat-title">CHEAT MENU</div>
          <div className="cheat-sub">Press ` to close</div>
          <div className="cheat-group">Toggles</div>
          {([
            ['god', 'God mode'],
            ['infStamina', 'Infinite stamina'],
            ['infCharges', 'Infinite item charges'],
            ['noSkillChecks', 'No skill checks'],
            ['revealAll', 'Reveal everything'],
            ['fastRepair', 'Instant-ish rituals'],
            ['revealFragmites', 'Reveal fragmites'],
            ['fragmiteMagnet', 'Fragmite magnet'],
            ['noPerkCooldowns', 'No perk cooldowns'],
            ['silentKiller', 'No terror radius'],
          ] as const).map(([key, label]) => (
            <div
              key={key}
              className={'cheat-toggle' + (cheats[key] ? ' on' : '')}
              onClick={() => setCheats((c) => ({ ...c, [key]: !c[key] }))}
            >
              <span>{label}</span>
              <span className="cheat-pill">{cheats[key] ? 'ON' : 'OFF'}</span>
            </div>
          ))}
          <div className="cheat-group">Move speed</div>
          <div className="cheat-speed">
            {[1, 1.5, 2, 3].map((sp) => (
              <button key={sp} className={cheats.speed === sp ? 'on' : ''} onClick={() => setCheats((c) => ({ ...c, speed: sp }))}>
                {sp}x
              </button>
            ))}
          </div>
          <div className="cheat-group">Actions</div>
          <button className="cheat-action" onClick={() => cheatAction('rituals')}>
            Complete all rituals
          </button>
          <button className="cheat-action" onClick={() => cheatAction('heal')}>
            Heal / free all survivors
          </button>
          <button className="cheat-action" onClick={() => cheatAction('refill')}>
            Refill item charges
          </button>
          <button className="cheat-action" onClick={() => cheatAction('rifts')}>
            Restore all rift anchors
          </button>
          <button className="cheat-action" onClick={() => cheatAction('fragmiteBoon')}>
            Grant fragmite boon
          </button>
          <button className="cheat-action" onClick={() => cheatAction('respawnFragmites')}>
            Respawn all fragmites
          </button>
          <button className="cheat-action" onClick={() => cheatAction('frenzy')}>
            Trigger harvest frenzy
          </button>
          <button className="cheat-action" onClick={() => cheatAction('clearStatus')}>
            Clear all status effects
          </button>
          <button className="cheat-action" onClick={() => cheatAction('teleport')}>
            Teleport killer far away
          </button>
          <button className="cheat-action" onClick={() => cheatAction('endEscape')}>
            End trial: survivors escape
          </button>
          <button className="cheat-action" onClick={() => cheatAction('endKill')}>
            End trial: killer wins
          </button>
        </div>
      )}

      {showGame && paused && (
        <div className="overlay on" id="ovPause">
          <div className="ov-box">
            <div className="ov-title">PAUSED</div>
            <div className="btn-row" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={resumeGame}>RESUME</button>
              <button className="btn" onClick={quitGame}>QUIT</button>
            </div>
          </div>
        </div>
      )}

      {/* Results overlay */}
      {showGame && endStats && (
        <div className="overlay on" id="ovEnd">
          <div className="ov-box">
            <div className={endStats.className} id="endTitle">{endStats.title}</div>
            <div className="ov-stats" id="endStats" dangerouslySetInnerHTML={{ __html: endStats.body }} />
            <div className="btn-row" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={goTitle}>RETURN</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
