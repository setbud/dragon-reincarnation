import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flame,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  ActiveRunCheckpoint,
  ARENA_MILESTONES,
  clearActiveRunCheckpoint,
  D20_EVENTS,
  D20EventDef,
  GODDESS_BLESSINGS,
  loadActiveRunCheckpoint,
  loadSaveData,
  MASTERY_FALLBACK_CARDS,
  persistSaveData,
  RUN_UPGRADE_CARDS,
  RunUpgradeCard,
  saveActiveRunCheckpoint,
  SaveData,
  VESSEL_ORDER,
  VESSELS,
  VesselId,
} from './data/vessels';
import { sfx } from './engine/audio';
import { GameWorld3D, HudSnapshot, RunEndSummary, ShopOffer } from './engine/GameWorld3D';
import { VesselTurntable3D } from './engine/meshes3d';
import {
  D20DieSvg,
  GameIconId,
  GameIconImg,
  getRelicIconForCard,
  VesselBadgeSvg,
} from './components/VesselBadgeSvg';

type ModalKind =
  | null
  | 'altar'
  | 'chronicle'
  | 'guide'
  | 'pause'
  | 'upgrade3'
  | 'd20'
  | 'victory'
  | 'death_reincarnate'
  | 'rename';

const INITIAL_HUD: HudSnapshot = {
  hp: 155,
  maxHp: 155,
  shield: 0,
  maxShield: 0,
  level: 1,
  xp: 0,
  xpToNext: 55,
  runTimeSec: 0,
  endlessMode: false,
  ultCharge: 45,
  dashCooldownPct: 1,
  potions: 2,
  floor: 1,
  room: 1,
  killsInRoom: 0,
  totalEnemiesInRoom: 6,
  totalKills: 0,
  gold: 0,
  shardsEarned: 0,
  score: 0,
  combo: 0,
  comboRank: 'D',
  frenzyActive: false,
  comboTimerPct: 0,
  atkPct: 100,
  spdPct: 100,
  critPct: 25,
  roomCurse: null,
  synergies: [],
  focusedName: null,
  shopOffers: [],
  boss: null,
  bannerText: null,
  bannerTone: 'info',
  portalReady: false,
  undyingAvailable: false,
};

function cryptoRollD20(): number {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return (buf[0] % 20) + 1;
  }
  return 1 + Math.floor(Math.random() * 20);
}

const SHOP_ICON_MAP: Record<ShopOffer['id'], GameIconId> = {
  reroll: 'ring',
  potion: 'potion',
  aegis: 'crown',
  whetstone: 'blades',
  soul_seal: 'lightning',
};

function getD20OutcomeCopy(eventId: string, won: boolean): string {
  if (won) {
    switch (eventId) {
      case 'blood_dragon_altar':
        return 'Efek: Mendapat Segel Pembantai Naga (+32% ATK & perlambat peluru Boss) + 15 Soul Shard!';
      case 'chained_royal_chest':
        return 'Efek: Mengantongi +120 Gold, +18 Soul Shard & Relik Proyektil Kembar (100% ATK)!';
      case 'obsidian_anvil':
        return 'Efek: Senjata ditempa +24% ATK permanen di run ini & Relik Riposte Kilat!';
      case 'dragon_gambler_shrine':
        return 'Efek: Mengantongi +110 Gold, +14 Soul Shard & Relik Sepatu Kilat Hampa!';
      default:
        return 'Efek: Max HP +55, Ultimate langsung 100% & Relik Rune Penembus!';
    }
  }
  switch (eventId) {
    case 'blood_dragon_altar':
      return 'Efek Kutukan: Kehilangan 20% HP saat ini.';
    case 'chained_royal_chest':
      return 'Efek Jebakan: Kehilangan 20% HP saat ini, namun tetap mengantongi +40 Gold.';
    case 'obsidian_anvil':
      return 'Efek Percikan Bara: Kehilangan 18% HP saat ini, namun mendapat +35 Perisai Baja.';
    case 'dragon_gambler_shrine':
      return 'Efek Taruhan Meleset: Kehilangan 20% HP saat ini, namun mengantongi +45 Gold hiburan.';
    default:
      return 'Efek Racun Eter: Kehilangan 18% HP saat ini, namun Ultimate terisi penuh 100%.';
  }
}

function formatRunClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getSynergyPartnerHint(cardId: string, owned: string[]): string | null {
  if (cardId === 'chain_arc' && (owned.includes('oil_igniter') || owned.includes('meteor_crown'))) {
    return 'BADAI PETIR MAGMA';
  }
  if ((cardId === 'oil_igniter' || cardId === 'meteor_crown') && owned.includes('chain_arc')) {
    return 'BADAI PETIR MAGMA';
  }
  if ((cardId === 'wall_breaker' && owned.includes('twin_fang')) || (cardId === 'twin_fang' && owned.includes('wall_breaker'))) {
    return 'GUNCANGAN GRAVITASI';
  }
  if ((cardId === 'crimson_fang' && owned.includes('piercing_rune')) || (cardId === 'piercing_rune' && owned.includes('crimson_fang'))) {
    return 'PEMBURU DARAH ABADI';
  }
  if ((cardId === 'phantom_boots' && owned.includes('mana_harvester')) || (cardId === 'mana_harvester' && owned.includes('phantom_boots'))) {
    return 'DEWA KILAT HAMPA';
  }
  return null;
}

/**
 * Native <dialog> wrapper following Modern Web Guidance best practices
 */
const NativeModal: React.FC<{
  open: boolean;
  onClose?: () => void;
  preventDismiss?: boolean;
  children: React.ReactNode;
}> = ({ open, onClose, preventDismiss = false, children }) => {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="game-dialog"
      onCancel={(e) => {
        if (preventDismiss) {
          e.preventDefault();
        } else if (onClose) {
          e.preventDefault();
          onClose();
        }
      }}
      onClick={(e) => {
        if (!preventDismiss && onClose && e.target === ref.current) {
          onClose();
        }
      }}
    >
      {open ? <div className="modal-card">{children}</div> : null}
    </dialog>
  );
};

export const App: React.FC = () => {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [savedRun, setSavedRun] = useState<ActiveRunCheckpoint | null>(() =>
    loadActiveRunCheckpoint()
  );
  const [inMatch, setInMatch] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [modal, setModal] = useState<ModalKind>(null);

  // Altar & Evolusi state
  const [altarTab, setAltarTab] = useState<'vessels' | 'inherit' | 'forge'>('vessels');
  const [inspectVessel, setInspectVessel] = useState<VesselId>(() => loadSaveData().selectedVessel);

  // Mid-run 3-card upgrade & D20 state
  const [upgradeChoices, setUpgradeChoices] = useState<RunUpgradeCard[]>([]);
  const [activeD20, setActiveD20] = useState<D20EventDef>(D20_EVENTS[0]);
  const [d20Rolling, setD20Rolling] = useState(false);
  const [d20Value, setD20Value] = useState<number | null>(null);
  const [d20ResultMsg, setD20ResultMsg] = useState<{
    won: boolean;
    total: number;
    raw: number;
    bonus: number;
  } | null>(null);

  // Death & Victory & Pause state
  const [deathSummary, setDeathSummary] = useState<RunEndSummary | null>(null);
  const [victorySummary, setVictorySummary] = useState<RunEndSummary | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [shopToast, setShopToast] = useState<string | null>(null);
  const [onboardingStep, setOnboardingStep] = useState<number>(() =>
    loadSaveData().onboardingDone ? 3 : 0
  );
  const [nameDraft, setNameDraft] = useState(save.playerName);

  const worldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameWorld3D | null>(null);
  const turntableBoxRef = useRef<HTMLDivElement | null>(null);
  const turntableRef = useRef<VesselTurntable3D | null>(null);
  const homeTurntableBoxRef = useRef<HTMLDivElement | null>(null);
  const homeTurntableRef = useRef<VesselTurntable3D | null>(null);
  const lastD20IdRef = useRef<string>('');

  const pickDistinctUpgrades = (engine: GameWorld3D | null) => {
    const owned = engine?.getAcquiredCards() ?? [];
    const available = [...RUN_UPGRADE_CARDS]
      .filter((c) => !owned.includes(c.id))
      .sort(() => Math.random() - 0.5);
    const picked: RunUpgradeCard[] = available.slice(0, 3);
    if (picked.length < 3) {
      const fallbacks = [...MASTERY_FALLBACK_CARDS].sort(() => Math.random() - 0.5);
      for (const fb of fallbacks) {
        if (picked.length >= 3) break;
        picked.push(fb);
      }
    }
    setUpgradeChoices(picked);
  };

  const persistEngineCheckpoint = (engine: GameWorld3D | null, nextF?: number, nextR?: number) => {
    if (!engine) return;
    const cp = engine.exportCheckpoint(nextF, nextR);
    saveActiveRunCheckpoint(cp);
    setSavedRun(cp);
  };

  // Sync audio & save
  useEffect(() => {
    sfx.enabled = save.soundOn;
    persistSaveData(save);
  }, [save]);

  // Global Escape key to toggle Pause during active combat!
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (inMatch && modal === null) {
        e.preventDefault();
        engineRef.current?.setPaused(true);
        setConfirmExit(false);
        setModal('pause');
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [inMatch, modal]);

  // Initialize 3D Game World once
  useEffect(() => {
    if (!worldCanvasRef.current || !inkCanvasRef.current) return;
    let engine: GameWorld3D | null = null;
    try {
      engine = new GameWorld3D(worldCanvasRef.current, inkCanvasRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onPlayerAction: (act) => {
        setOnboardingStep((prev) => {
          if (prev >= 3) return prev;
          if (prev === 0 && act === 'move') return 1;
          if (prev === 1 && act === 'dash') return 2;
          if (prev === 2 && act === 'ult') {
            setSave((s) => (s.onboardingDone ? s : { ...s, onboardingDone: true }));
            return 3;
          }
          return prev;
        });
      },
      onRoomCleared: ({ floor, room, wasBoss }) => {
        setShopToast(null);
        // Bank incremental shards & best records on every room clear so Endless progress is NEVER lost!
        const deltaShards = engine?.consumeUnbankedShards() ?? 0;
        const nextFloor = room < 3 ? floor : floor + 1;
        const nextRoom = room < 3 ? room + 1 : 1;
        if (engine) {
          const cp = engine.exportCheckpoint(nextFloor, nextRoom);
          saveActiveRunCheckpoint(cp);
          setSavedRun(cp);
          setSave((prev) => ({
            ...prev,
            soulShards: prev.soulShards + deltaShards,
            highScore: Math.max(prev.highScore, cp.score),
            bestFloor: Math.max(prev.bestFloor, floor),
          }));
        }

        if (room === 2 && !wasBoss) {
          // Trigger non-repeating D20 Altar / Mimic Encounter before Boss Lair!
          const pool = D20_EVENTS.filter((e) => e.id !== lastD20IdRef.current);
          const idx = cryptoRollD20() % pool.length;
          const ev = pool[idx] ?? D20_EVENTS[0];
          lastD20IdRef.current = ev.id;
          setActiveD20(ev);
          setD20Value(null);
          setD20Rolling(false);
          setD20ResultMsg(null);
          setModal('d20');
        } else {
          pickDistinctUpgrades(engine);
          setModal('upgrade3');
        }
      },
      onCampaignVictory: (summary) => {
        setVictorySummary(summary);
        const deltaShards = engine?.consumeUnbankedShards() ?? 0;
        if (engine) {
          const cp = engine.exportCheckpoint(4, 1);
          cp.endlessMode = true;
          saveActiveRunCheckpoint(cp);
          setSavedRun(cp);
        }
        setSave((prev) => {
          const entry = {
            id: `${Date.now()}`,
            cycle: prev.cycle,
            vesselId: summary.vesselId,
            inheritedSkillId: summary.inheritedSkillId,
            floor: summary.floor,
            score: summary.score,
            kills: summary.kills,
            shardsEarned: summary.shardsEarned,
            cause: summary.cause,
            victory: true,
            timestamp: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          };
          return {
            ...prev,
            victories: (prev.victories || 0) + 1,
            soulShards: prev.soulShards + deltaShards,
            highScore: Math.max(prev.highScore, summary.score),
            bestFloor: Math.max(prev.bestFloor, summary.floor),
            history: [entry, ...prev.history].slice(0, 15),
          };
        });
        setModal('victory');
      },
      onPlayerDied: (summary) => {
        clearActiveRunCheckpoint();
        setSavedRun(null);
        setDeathSummary(summary);
        const deltaShards = engine?.consumeUnbankedShards() ?? 0;
        setSave((prev) => {
          const diedVesselSkill = VESSELS[summary.vesselId].inheritedSkill.id;
          const nextInheritedList = prev.unlockedInheritedSkills.includes(diedVesselSkill)
            ? prev.unlockedInheritedSkills
            : [...prev.unlockedInheritedSkills, diedVesselSkill];

          const entry = {
            id: `${Date.now()}`,
            cycle: prev.cycle,
            vesselId: summary.vesselId,
            inheritedSkillId: summary.inheritedSkillId,
            floor: summary.floor,
            score: summary.score,
            kills: summary.kills,
            shardsEarned: summary.shardsEarned,
            cause: summary.cause,
            timestamp: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          };

          return {
            ...prev,
            cycle: prev.cycle + 1,
            soulShards: prev.soulShards + deltaShards,
            highScore: Math.max(prev.highScore, summary.score),
            bestFloor: Math.max(prev.bestFloor, summary.floor),
            unlockedInheritedSkills: nextInheritedList,
            history: [entry, ...prev.history].slice(0, 15),
          };
        });
        setInspectVessel(summary.vesselId);
        setModal('death_reincarnate');
      },
    });
      engine.setPaused(true);
      engineRef.current = engine;
    } catch (err) {
      console.error('WebGL init error:', err);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Mount/update Live 3D Active-Vessel Hero Stage on Home Screen (disposed during match/modals!)
  useEffect(() => {
    const showHomeHero = !inMatch && modal === null;
    if (!showHomeHero) {
      if (homeTurntableRef.current) {
        homeTurntableRef.current.dispose();
        homeTurntableRef.current = null;
      }
      return;
    }

    const timer = window.setTimeout(() => {
      if (!homeTurntableBoxRef.current) return;
      try {
        if (!homeTurntableRef.current) {
          homeTurntableRef.current = new VesselTurntable3D(homeTurntableBoxRef.current);
        }
        homeTurntableRef.current.setVessel(save.selectedVessel, save.selectedInheritedSkill);
      } catch (err) {
        console.error('Home Hero 3D init error:', err);
      }
    }, 25);

    return () => window.clearTimeout(timer);
  }, [inMatch, modal, save.selectedVessel, save.selectedInheritedSkill]);

  // Mount/update 3D Vessel Turntable inside Altar modal
  useEffect(() => {
    const shouldShowTurntable = modal === 'altar' && altarTab === 'vessels';
    if (!shouldShowTurntable) {
      if (turntableRef.current) {
        turntableRef.current.dispose();
        turntableRef.current = null;
      }
      return;
    }

    const timer = window.setTimeout(() => {
      if (!turntableBoxRef.current) return;
      try {
        if (!turntableRef.current) {
          turntableRef.current = new VesselTurntable3D(turntableBoxRef.current);
        }
        turntableRef.current.setVessel(inspectVessel, save.selectedInheritedSkill);
      } catch (err) {
        console.error('Turntable init error:', err);
      }
    }, 30);

    return () => window.clearTimeout(timer);
  }, [modal, altarTab, inspectVessel, save.selectedInheritedSkill]);

  const startExpedition = (overrideSave?: SaveData) => {
    const active = overrideSave ?? save;
    clearActiveRunCheckpoint();
    setSavedRun(null);
    sfx.unlock();
    sfx.playLevelUp();
    setModal(null);
    setInMatch(true);
    engineRef.current?.startNewRun({
      vesselId: active.selectedVessel,
      inheritedSkillId: active.selectedInheritedSkill,
      blessingId: active.activeBlessingId,
      permUpgrades: active.permUpgrades,
    });
  };

  const resumeSavedExpedition = () => {
    if (!savedRun) return;
    sfx.unlock();
    sfx.playLevelUp();
    setSave((prev) => ({
      ...prev,
      selectedVessel: savedRun.vesselId,
      selectedInheritedSkill: savedRun.inheritedSkillId,
      activeBlessingId: savedRun.blessingId,
    }));
    setModal(null);
    setInMatch(true);
    engineRef.current?.resumeFromCheckpoint(savedRun, save.permUpgrades);
  };

  const cycleEquippedVessel = (dir: -1 | 1) => {
    const list = VESSEL_ORDER.filter((v) => save.unlockedVessels.includes(v));
    if (list.length <= 1) return;
    const idx = list.indexOf(save.selectedVessel);
    const next = list[(idx + dir + list.length) % list.length];
    sfx.playCoin();
    setSave((prev) => ({ ...prev, selectedVessel: next }));
  };

  const toggleSound = () => {
    setSave((prev) => ({ ...prev, soundOn: !prev.soundOn }));
  };

  const openPause = () => {
    engineRef.current?.setPaused(true);
    setConfirmExit(false);
    setModal('pause');
  };

  const resumeMatch = () => {
    setConfirmExit(false);
    setModal(null);
    engineRef.current?.setPaused(false);
  };

  const quitToHome = (clearCheckpoint = false) => {
    if (clearCheckpoint) {
      clearActiveRunCheckpoint();
      setSavedRun(null);
    } else if (engineRef.current) {
      const deltaShards = engineRef.current.consumeUnbankedShards();
      if (deltaShards > 0) {
        setSave((prev) => ({ ...prev, soulShards: prev.soulShards + deltaShards }));
      }
      persistEngineCheckpoint(engineRef.current);
    }
    // Clean abort: stops loop & clears projectiles so it is NEVER logged as a death!
    engineRef.current?.abortRun();
    setConfirmExit(false);
    setModal(null);
    setInMatch(false);
  };

  const handleShopBuy = (
    itemId: 'potion' | 'whetstone' | 'aegis' | 'soul_seal' | 'reroll',
    okLabel: string
  ) => {
    const ok = engineRef.current?.purchaseShopItem(itemId);
    if (!ok) return;
    if (itemId === 'reroll') {
      pickDistinctUpgrades(engineRef.current);
    } else if (itemId === 'soul_seal' && engineRef.current) {
      const deltaShards = engineRef.current.consumeUnbankedShards();
      if (deltaShards > 0) {
        setSave((prev) => ({ ...prev, soulShards: prev.soulShards + deltaShards }));
      }
    }
    setShopToast(okLabel);
  };

  const handleUnlockOrSelectVessel = (vid: VesselId) => {
    const v = VESSELS[vid];
    const isUnlocked = save.unlockedVessels.includes(vid);
    if (isUnlocked) {
      sfx.playCoin();
      setSave((prev) => ({ ...prev, selectedVessel: vid }));
      return;
    }
    if (save.soulShards < v.unlockCost) return;
    sfx.playLevelUp();
    setSave((prev) => ({
      ...prev,
      soulShards: prev.soulShards - v.unlockCost,
      unlockedVessels: [...prev.unlockedVessels, vid],
      unlockedInheritedSkills: prev.unlockedInheritedSkills.includes(v.inheritedSkill.id)
        ? prev.unlockedInheritedSkills
        : [...prev.unlockedInheritedSkills, v.inheritedSkill.id],
      selectedVessel: vid,
    }));
  };

  const handleRollD20 = () => {
    if (d20Rolling || d20ResultMsg) return;
    setD20Rolling(true);
    sfx.playDiceRoll();
    let ticks = 0;
    const interval = window.setInterval(() => {
      ticks += 1;
      setD20Value(cryptoRollD20());
      if (ticks >= 9) {
        window.clearInterval(interval);
        const raw = cryptoRollD20();
        const bonus = save.activeBlessingId === 'fate_dice' ? 4 : 1;
        const total = raw + bonus;
        const won = raw === 20 || (raw !== 1 && total >= activeD20.dc);
        setD20Value(raw);
        setD20Rolling(false);
        setD20ResultMsg({ won, total, raw, bonus });
      }
    }, 55);
  };

  const activeVesselDef = VESSELS[save.selectedVessel];
  const activeInheritedDef = useMemo(() => {
    return (
      Object.values(VESSELS).find((v) => v.inheritedSkill.id === save.selectedInheritedSkill)
        ?.inheritedSkill ?? VESSELS.slime.inheritedSkill
    );
  }, [save.selectedInheritedSkill]);

  const activeBlessingDef = useMemo(() => {
    return (
      GODDESS_BLESSINGS.find((b) => b.id === save.activeBlessingId) ?? GODDESS_BLESSINGS[0]
    );
  }, [save.activeBlessingId]);

  const combinedLeaderboard = useMemo(() => {
    const rows: { name: string; vessel: string; floor: number; score: number; isPlayer: boolean }[] =
      ARENA_MILESTONES.map((m) => ({ ...m, isPlayer: false }));

    const playerTop = save.history
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (playerTop.length > 0) {
      playerTop.forEach((h) => {
        rows.push({
          name: `${save.playerName} (S#${h.cycle})`,
          vessel: VESSELS[h.vesselId].name,
          floor: h.floor,
          score: h.score,
          isPlayer: true,
        });
      });
    } else if (save.highScore > 0) {
      rows.push({
        name: `${save.playerName} (Kamu)`,
        vessel: VESSELS[save.selectedVessel].name,
        floor: save.bestFloor,
        score: save.highScore,
        isPlayer: true,
      });
    }

    return rows
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((item, i) => ({ ...item, rank: i + 1 }));
  }, [save.highScore, save.playerName, save.bestFloor, save.selectedVessel, save.history]);

  const cinders = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        left: `${(i * 19 + 7) % 96}%`,
        delay: `${(i * 0.42) % 5}s`,
        dur: `${4.2 + (i % 4) * 0.75}s`,
      })),
    []
  );

  const inspectedDef = VESSELS[inspectVessel];
  const inspectedUnlocked = save.unlockedVessels.includes(inspectVessel);
  const hpSegCount = 10;
  const filledHpSegs = Math.ceil((hud.hp / Math.max(1, hud.maxHp)) * hpSegCount);
  const roomPct =
    hud.totalEnemiesInRoom > 0
      ? Math.min(100, Math.round((hud.killsInRoom / hud.totalEnemiesInRoom) * 100))
      : 100;

  return (
    <>
      {/* 3D WebGL Stage & 2D Floating Damage Overlay */}
      <canvas ref={worldCanvasRef} className="stage-canvas" />
      <div className="vignette-layer" />
      <canvas ref={inkCanvasRef} className="ink-canvas" />

      {/* =====================================================
          FULL-BLEED COMMERCIAL HOME DECK
          ===================================================== */}
      {!inMatch && (
        <section
          className="hangar"
          style={{ '--hero-tint': activeVesselDef.tint } as React.CSSProperties}
          aria-label="Layar Utama Dragon Reincarnation"
        >
          <img
            src="./assets/cover.jpg"
            alt="Gerbang penjara bawah tanah Naga Purba"
            className="poster-img poster-backdrop"
          />
          <div className="cover-mist" />
          <div className="cinders" aria-hidden="true">
            {cinders.map((c, idx) => (
              <i
                key={idx}
                style={{
                  left: c.left,
                  animationDelay: c.delay,
                  animationDuration: c.dur,
                }}
              />
            ))}
          </div>

          {/* Live 3D Active-Vessel Hero Stage (Always reflects your actual equipped monster!) */}
          <div className="home-hero-stage" aria-label={`Model 3D Wadah Aktif: ${activeVesselDef.name}`}>
            <div className="home-hero-aura" />
            <div ref={homeTurntableBoxRef} className="home-hero-canvas-host" />
            <div className="home-hero-caption">
              <span className="hero-tier-chip">TIER {activeVesselDef.tier} · WADAH AKTIF</span>
              <strong>{activeVesselDef.name.toUpperCase()}</strong>
              <small>Geser model 3D untuk memutar</small>
            </div>
          </div>

          {/* Top Bar: Profile + Quick Tools */}
          <header className="home-topbar">
            <button
              type="button"
              className="profile-pill"
              onClick={() => {
                setNameDraft(save.playerName);
                setModal('rename');
              }}
              aria-label="Ubah nama panggilan pemain"
            >
              <VesselBadgeSvg vesselId={save.selectedVessel} size={38} />
              <div className="profile-meta">
                <strong>{save.playerName}</strong>
                <small>
                  {save.soulShards} SHARD · SIKLUS #{save.cycle}
                </small>
              </div>
            </button>

            <div className="top-tools">
              <button
                type="button"
                className="bezel-btn"
                onClick={() => setModal('guide')}
                aria-label="Buka panduan bermain dan sinergi elemen"
              >
                <BookOpen size={18} />
                <span>Panduan</span>
              </button>
              <button
                type="button"
                className="bezel-btn"
                onClick={toggleSound}
                aria-label={save.soundOn ? 'Matikan suara' : 'Nyalakan suara'}
              >
                {save.soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
              </button>
            </div>
          </header>

          {/* Main Left/Bottom Action Deck */}
          <main className="home-deck">
            <div className="home-deck-inner">
              <div className="wordmark">
                <div className="wordmark-eyebrow">
                  <i />
                  <span>ISEKAI DUNGEON 3D</span>
                  <i />
                </div>
                <h1 className="logo-stack">
                  <span className="logo-silver">DRAGON</span>
                  <span className="logo-gold">REINCARNATION</span>
                </h1>
              </div>

              <div
                className="active-vessel-showcase"
                style={{ '--v-tint': activeVesselDef.tint } as React.CSSProperties}
              >
                {save.unlockedVessels.length > 1 && (
                  <button
                    type="button"
                    className="vessel-cycle-btn"
                    onClick={() => cycleEquippedVessel(-1)}
                    aria-label="Ganti ke wadah sebelumnya"
                  >
                    <ChevronLeft size={18} />
                  </button>
                )}
                <VesselBadgeSvg vesselId={save.selectedVessel} size={50} />
                <div className="avs-meta">
                  <small>{activeVesselDef.title}</small>
                  <strong>{activeVesselDef.name}</strong>
                  <span>
                    Ult: <b>{activeVesselDef.activeSkill.name}</b> · Warisan:{' '}
                    <em>{activeInheritedDef.name}</em>
                  </span>
                </div>
                {save.unlockedVessels.length > 1 && (
                  <button
                    type="button"
                    className="vessel-cycle-btn"
                    onClick={() => cycleEquippedVessel(1)}
                    aria-label="Ganti ke wadah berikutnya"
                  >
                    <ChevronRight size={18} />
                  </button>
                )}
              </div>

              {savedRun && (
                <button
                  type="button"
                  className="btn-resume-run"
                  onClick={resumeSavedExpedition}
                >
                  <GameIconImg icon="lightning" size={26} />
                  <div className="resume-meta">
                    <strong>
                      LANJUTKAN EKSPEDISI ({savedRun.endlessMode ? 'ENDLESS ' : ''}L.{savedRun.floor}-
                      {savedRun.room})
                    </strong>
                    <small>
                      {VESSELS[savedRun.vesselId].name} · LV.{savedRun.runLevel} · Skor{' '}
                      {savedRun.score.toLocaleString('id-ID')}
                    </small>
                  </div>
                  <ChevronRight size={22} />
                </button>
              )}

              <div className="cta-deploy-wrap">
                <div className="mission-ribbon">
                  TARGET: 3 LANTAI NAGA · SIKLUS #{save.cycle}
                  {save.victories > 0 ? ` · ${save.victories}x TAMAT` : ''}
                </div>
                <button
                  type="button"
                  className="btn-start-gold"
                  onClick={() => startExpedition()}
                >
                  <span>{savedRun ? 'MULAI SIKLUS BARU' : 'MULAI EKSPEDISI'}</span>
                  <ChevronRight size={26} strokeWidth={3} />
                </button>
              </div>

              <div className="sub-actions-grid">
                <button
                  type="button"
                  className="tile-btn"
                  onClick={() => {
                    setInspectVessel(save.selectedVessel);
                    setAltarTab('vessels');
                    setModal('altar');
                  }}
                >
                  <GameIconImg icon="ring" size={22} />
                  <span>ALTAR &amp; EVOLUSI</span>
                </button>
                <button
                  type="button"
                  className="tile-btn accent-amber"
                  onClick={() => setModal('chronicle')}
                >
                  <GameIconImg icon="crown" size={22} />
                  <span>KRONIK &amp; REKOR</span>
                </button>
              </div>

              <div className="control-hint-line">
                Geser / WASD gerak · Ketuk musuh / R untuk Fokus · Space Parry · ESC Jeda
              </div>

              <div className="leaderboard-card">
                <div className="lb-header">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <GameIconImg icon="crown" size={18} /> REKOR &amp; TARGET ARENA
                  </span>
                  <span className="lb-tag">TERBAIK L.{save.bestFloor}</span>
                </div>
                <div className="lb-grid">
                  {combinedLeaderboard.map((row) => (
                    <div key={`${row.rank}-${row.name}`} className={`lb-row ${row.isPlayer ? 'is-me' : ''}`}>
                      <span
                        className={`lb-rank ${
                          row.rank === 1 ? 'r1' : row.rank === 2 ? 'r2' : row.rank === 3 ? 'r3' : ''
                        }`}
                      >
                        {row.rank}
                      </span>
                      <span className="lb-name">{row.name}</span>
                      <span className="lb-score">{row.score.toLocaleString('id-ID')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </main>
        </section>
      )}

      {/* =====================================================
          IN-GAME 3D COMBAT CHROME HUD (COMPACT & HIGH-SIGNAL)
          ===================================================== */}
      {inMatch && (
        <div className={`hud-chrome ${hud.boss ? 'has-boss' : ''}`}>
          {/* Overlap-Proof Responsive CSS Grid Top Zone */}
          <div className="hud-top-grid">
            {/* Area 1: Top-Left Vitals & LV/XP */}
            <div className="hud-area-vitals">
              <div className="vitals-plate">
                <VesselBadgeSvg vesselId={save.selectedVessel} size={34} />
                <div className="vitals-bars">
                  <div className="vitals-Nums">
                    <span>
                      {hud.hp} / {hud.maxHp}
                    </span>
                    <em className="lv-pill">LV.{hud.level}</em>
                  </div>
                  <div className={`hp-segments ${hud.hp / Math.max(1, hud.maxHp) < 0.3 ? 'low' : ''}`}>
                    {Array.from({ length: hpSegCount }, (_, idx) => (
                      <i key={idx} className={idx < filledHpSegs ? 'on' : ''} />
                    ))}
                  </div>
                  <div className="xp-strip" title={`XP ${hud.xp} / ${hud.xpToNext}`}>
                    <i
                      style={{
                        width: `${Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpToNext)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {(hud.shield > 0 || hud.undyingAvailable) && (
                <div className="shield-strip">
                  <Shield size={12} color="#44ddff" />
                  <span>
                    {hud.shield > 0 ? `Perisai ${hud.shield}` : ''}
                    {hud.shield > 0 && hud.undyingAvailable ? ' · ' : ''}
                    {hud.undyingAvailable ? 'Tekad Siap' : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Area 2: Top-Right Loot, Sound, Pause */}
            <div className="hud-area-right">
              <div className="loot-pill">
                <span className="loot-gold">{hud.gold}G</span>
                <span className="loot-shard">+{hud.shardsEarned}S</span>
              </div>
              <button
                type="button"
                className="bezel-btn"
                onClick={toggleSound}
                aria-label={save.soundOn ? 'Matikan suara' : 'Nyalakan suara'}
              >
                {save.soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
              <button
                type="button"
                className="bezel-btn"
                onClick={openPause}
                aria-label="Jeda permainan (ESC)"
              >
                <Pause size={18} />
              </button>
            </div>

            {/* Area 3: Top-Center Stack (Objective + Curse + Boss HP Bar in normal flex flow!) */}
            <div className="hud-area-center">
              <div className="hud-objective">
                <div className="obj-row">
                  <span className="obj-where">
                    {hud.endlessMode
                      ? `ENDLESS L.${hud.floor}-${hud.room}`
                      : `LANTAI ${hud.floor}/3 · R.${hud.room}`}
                  </span>
                  <span className="obj-meta-inline">
                    {formatRunClock(hud.runTimeSec)} · {hud.score.toLocaleString('id-ID')}
                  </span>
                  <span className="obj-progress-txt">
                    {hud.portalReady
                      ? 'PORTAL BUKA!'
                      : `${hud.killsInRoom}/${hud.totalEnemiesInRoom}`}
                  </span>
                </div>
                <div className="obj-track">
                  <i style={{ width: `${hud.portalReady ? 100 : roomPct}%` }} />
                </div>
                {hud.roomCurse && (
                  <div className="room-curse-strip">
                    <Flame size={11} color="#ff7a5c" />
                    <span>{hud.roomCurse}</span>
                  </div>
                )}
              </div>

              {hud.boss && (
                <div className={`hud-boss ${hud.boss.telegraphing ? 'telegraph' : ''}`}>
                  <div className="boss-head">
                    <span className="boss-title-wrap">
                      <GameIconImg icon="boss" size={20} />
                      <span className="boss-name-txt">{hud.boss.name}</span>
                      <em className={`boss-phase-tag p${hud.boss.phase}`}>
                        FASE {hud.boss.phase}
                      </em>
                    </span>
                    <span className="boss-hp-nums">
                      {hud.boss.hp} / {hud.boss.maxHp}
                    </span>
                  </div>
                  <div className="boss-bar-outer">
                    <i
                      style={{
                        width: `${Math.round((hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Area 4: Combo Rank Callout (always flows cleanly below Vitals/Boss!) */}
            {hud.combo > 1 && (
              <div className={`hud-area-combo combo-callout ${hud.frenzyActive ? 'frenzy' : ''}`}>
                <div className="combo-top-row">
                  <em className={`rank-badge rank-${hud.comboRank.toLowerCase()}`}>
                    {hud.comboRank}
                  </em>
                  <strong>{hud.combo}x</strong>
                  <span>{hud.frenzyActive ? 'AMUK!' : 'KOMBO'}</span>
                </div>
                <div className="combo-bar">
                  <i style={{ width: `${Math.round(hud.comboTimerPct * 100)}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Center Tactical Toast Banner / Onboarding Tip / Tappable Portal Entry Button */}
          {hud.portalReady ? (
            <button
              type="button"
              className="hud-banner perfect portal-cta-btn"
              onClick={() => engineRef.current?.enterPortalIfReady()}
            >
              MASUKI PORTAL UTARA &gt;&gt;
            </button>
          ) : onboardingStep < 3 && hud.bannerTone === 'info' ? (
            <div className="onboarding-pill">
              <span>
                {onboardingStep === 0
                  ? 'TIP 1/3: Geser layar / WASD bergerak (serang otomatis)'
                  : onboardingStep === 1
                    ? 'TIP 2/3: Tekan ELAK / Space saat peluru mendekat untuk PARRY!'
                    : 'TIP 3/3: Saat Ultimate 100%, tekan tombol kanan bawah / Q!'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOnboardingStep(3);
                  setSave((s) => ({ ...s, onboardingDone: true }));
                }}
              >
                Lewati
              </button>
            </div>
          ) : (
            hud.bannerText && (
              <div className={`hud-banner ${hud.bannerTone}`}>{hud.bannerText}</div>
            )
          )}

          {/* Bottom-Left Compact Tactical Thumb Buttons */}
          <div className="hud-rig">
            {hud.focusedName && (
              <div className="focus-lock-chip">
                <Crosshair size={11} />
                <span>TARGET: {hud.focusedName}</span>
              </div>
            )}
            {hud.synergies.length > 0 && (
              <div className="synergy-chips">
                {hud.synergies.map((syn) => (
                  <span key={syn}>
                    <Zap size={10} />
                    {syn}
                  </span>
                ))}
              </div>
            )}
            <div className="rig-row">
              <button
                type="button"
                className="tactical-slot-btn"
                style={{ '--slot-color': '#44ddff' } as React.CSSProperties}
                disabled={hud.dashCooldownPct < 1}
                onClick={() => engineRef.current?.triggerDash()}
                aria-label="Elak Cepat dan Parry Pantul Peluru"
              >
                <GameIconImg icon="dash" size={24} />
                <b>{hud.dashCooldownPct >= 1 ? 'ELAK' : `${Math.round(hud.dashCooldownPct * 100)}%`}</b>
                <small>PARRY</small>
              </button>

              <button
                type="button"
                className="tactical-slot-btn"
                style={{ '--slot-color': '#ff4d6d' } as React.CSSProperties}
                disabled={hud.potions <= 0 || hud.hp >= hud.maxHp}
                onClick={() => engineRef.current?.useCrimsonPotion()}
                aria-label="Minum Ramuan Penyembuh"
              >
                <GameIconImg icon="potion" size={24} />
                <b>x{hud.potions}</b>
                <small>RAMUAN</small>
              </button>

              <button
                type="button"
                className="tactical-slot-btn"
                style={
                  {
                    '--slot-color': hud.focusedName ? '#ff3b5c' : '#ffce38',
                  } as React.CSSProperties
                }
                onClick={() => engineRef.current?.cycleFocusTarget()}
                aria-label="Kunci Target Prioritas (Tab / R atau Ketuk Musuh)"
              >
                <GameIconImg icon="blades" size={24} />
                <b>{hud.focusedName ? 'KUNCI' : 'FOKUS'}</b>
                <small>TARGET</small>
              </button>
            </div>
          </div>

          {/* Bottom-Right Radial Ultimate Skill Button */}
          <button
            type="button"
            className={`hud-ult-btn ${hud.ultCharge >= 100 ? 'ready' : ''}`}
            style={{ '--pct': `${hud.ultCharge}%` } as React.CSSProperties}
            onClick={() => engineRef.current?.triggerUltimate()}
            aria-label={`Aktifkan Skill Ras: ${activeVesselDef.activeSkill.name}`}
          >
            <div className="hud-ult-inner">
              <GameIconImg icon="ult" size={32} rounded={false} />
              <span className="hud-ult-pct">
                {hud.ultCharge >= 100 ? 'SIAP!' : `${hud.ultCharge}%`}
              </span>
            </div>
            <span className="hud-ult-label">{activeVesselDef.activeSkill.name}</span>
          </button>
        </div>
      )}

      {/* =====================================================
          MODAL 1: ALTAR REINKARNASI & EVOLUSI 3D TURNTABLE
          ===================================================== */}
      <NativeModal open={modal === 'altar'} onClose={() => setModal(null)}>
        <div className="modal-header">
          <div>
            <small>ALTAR REINKARNASI · {save.soulShards} SOUL SHARD TERSEDIA</small>
            <h2>POHON EVOLUSI & SKILL WARISAN</h2>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={() => setModal(null)}
            aria-label="Tutup Altar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={altarTab === 'vessels' ? 'active' : ''}
            onClick={() => setAltarTab('vessels')}
          >
            Wadah Monster (8)
          </button>
          <button
            type="button"
            className={altarTab === 'inherit' ? 'active' : ''}
            onClick={() => setAltarTab('inherit')}
          >
            Skill Warisan & Dewi
          </button>
          <button
            type="button"
            className={altarTab === 'forge' ? 'active' : ''}
            onClick={() => setAltarTab('forge')}
          >
            Tempa Jiwa Permanen
          </button>
        </div>

        {altarTab === 'vessels' && (
          <div className="altar-grid">
            <div>
              <div className="vessel-rack">
                {VESSEL_ORDER.map((vid) => {
                  const v = VESSELS[vid];
                  const unlocked = save.unlockedVessels.includes(vid);
                  const equipped = save.selectedVessel === vid;
                  return (
                    <button
                      key={vid}
                      type="button"
                      className={`vessel-tile ${inspectVessel === vid ? 'active' : ''} ${
                        !unlocked ? 'locked' : ''
                      }`}
                      onClick={() => setInspectVessel(vid)}
                    >
                      <small className="tier-tag">T{v.tier}</small>
                      <small className="lock-tag">
                        {equipped ? 'AKTIF' : unlocked ? '' : `${v.unlockCost}S`}
                      </small>
                      <VesselBadgeSvg vesselId={vid} size={48} />
                      <span>{v.name}</span>
                    </button>
                  );
                })}
              </div>

              <p
                style={{
                  fontSize: '0.78rem',
                  color: '#aac7e3',
                  marginTop: 10,
                  lineHeight: 1.45,
                }}
              >
                Buka Wadah Tier II & Tier III dengan <b>Soul Shard</b> dari dungeon. Setiap
                wadah yang terbuka juga membuka <b>Skill Warisan</b>-nya untuk dipasang ke wadah lain!
              </p>
            </div>

            <div
              className="vessel-inspector"
              style={{ '--tint': inspectedDef.tint } as React.CSSProperties}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <small style={{ color: inspectedDef.tint, fontWeight: 800, fontSize: '0.72rem' }}>
                    {inspectedDef.title}
                  </small>
                  <h3 style={{ margin: '2px 0 0', fontSize: '1.2rem' }}>{inspectedDef.name}</h3>
                </div>
                {save.selectedVessel === inspectVessel ? (
                  <span className="lb-tag">DIGUNAKAN</span>
                ) : null}
              </div>

              <div className="turntable-box">
                <div ref={turntableBoxRef} style={{ width: '100%', height: '100%' }} />
                <span className="turntable-hint">Geser 3D untuk memutar wadah</span>
              </div>

              <div className="stat-bars-list">
                <div className="stat-bar-row">
                  <span>HP Dasar</span>
                  <div className="stat-bar-track">
                    <i style={{ width: `${Math.min(100, (inspectedDef.stats.hp / 280) * 100)}%` }} />
                  </div>
                  <b>{inspectedDef.stats.hp}</b>
                </div>
                <div className="stat-bar-row">
                  <span>Serangan</span>
                  <div className="stat-bar-track">
                    <i style={{ width: `${Math.min(100, (inspectedDef.stats.atk / 52) * 100)}%` }} />
                  </div>
                  <b>{inspectedDef.stats.atk}</b>
                </div>
                <div className="stat-bar-row">
                  <span>Kecepatan</span>
                  <div className="stat-bar-track">
                    <i style={{ width: `${Math.min(100, (inspectedDef.stats.speed / 7.5) * 100)}%` }} />
                  </div>
                  <b>{inspectedDef.stats.speed.toFixed(1)}</b>
                </div>
              </div>

              <div className="skill-callout-box">
                <strong>Ultimate Ras: {inspectedDef.activeSkill.name}</strong>
                {inspectedDef.activeSkill.desc}
              </div>

              <div
                className="skill-callout-box"
                style={{ borderLeftColor: '#44ddff' }}
              >
                <strong style={{ color: '#44ddff' }}>
                  Skill Warisan: {inspectedDef.inheritedSkill.name}
                </strong>
                {inspectedDef.inheritedSkill.shortDesc}
              </div>

              <button
                type="button"
                className="btn-action-primary"
                disabled={!inspectedUnlocked && save.soulShards < inspectedDef.unlockCost}
                onClick={() => handleUnlockOrSelectVessel(inspectVessel)}
              >
                {save.selectedVessel === inspectVessel
                  ? 'WADAH SEDANG AKTIF'
                  : inspectedUnlocked
                    ? `PAKAI ${inspectedDef.name.toUpperCase()}`
                    : `EVOLUSI · BUKA (${inspectedDef.unlockCost} SOUL SHARD)`}
              </button>
            </div>
          </div>
        )}

        {altarTab === 'inherit' && (
          <div className="altar-grid">
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.96rem', color: '#ffce38' }}>
                1. KUNCI 1 SKILL WARISAN KEHIDUPAN LALU
              </h3>
              <div className="list-stack">
                {VESSEL_ORDER.map((vid) => {
                  const sk = VESSELS[vid].inheritedSkill;
                  const unlocked = save.unlockedInheritedSkills.includes(sk.id);
                  const active = save.selectedInheritedSkill === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      disabled={!unlocked}
                      className={`option-row-card ${active ? 'selected' : ''}`}
                      onClick={() => {
                        sfx.playCoin();
                        setSave((prev) => ({ ...prev, selectedInheritedSkill: sk.id }));
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <VesselBadgeSvg vesselId={vid} size={34} />
                        <div>
                          <strong style={{ display: 'block', fontSize: '0.88rem' }}>
                            {sk.name}
                          </strong>
                          <small style={{ color: '#b4d0ea', fontSize: '0.75rem' }}>
                            {unlocked ? sk.fullDesc : `Buka atau tamatkan siklus dengan ${VESSELS[vid].name}`}
                          </small>
                        </div>
                      </div>
                      {active ? (
                        <span className="lb-tag">TERKUNCI</span>
                      ) : !unlocked ? (
                        <Lock size={16} color="#8ba6c2" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.96rem', color: '#44ddff' }}>
                2. PILIH BERKAH DEWI REINKARNASI
              </h3>
              <div className="list-stack">
                {GODDESS_BLESSINGS.map((b) => {
                  const active = save.activeBlessingId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`option-row-card ${active ? 'selected' : ''}`}
                      onClick={() => {
                        sfx.playCoin();
                        setSave((prev) => ({ ...prev, activeBlessingId: b.id }));
                      }}
                    >
                      <div>
                        <strong style={{ display: 'block', color: b.tint, fontSize: '0.9rem' }}>
                          {b.name}
                        </strong>
                        <small style={{ color: '#c4dcf2', fontSize: '0.77rem' }}>{b.desc}</small>
                      </div>
                      {active && <span className="lb-tag">AKTIF</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {altarTab === 'forge' && (
          <div className="list-stack">
            {[
              {
                key: 'hpLv' as const,
                title: 'Inti Vitalitas Abadi',
                icon: 'crown' as GameIconId,
                formatProgress: (lv: number) =>
                  lv >= 8
                    ? `MAKS: +${lv * 22} Max HP permanen di setiap reinkarnasi.`
                    : `Saat ini: +${lv * 22} Max HP → Lv.${lv + 1}: +${(lv + 1) * 22} Max HP permanen.`,
                baseCost: 18,
              },
              {
                key: 'atkLv' as const,
                title: 'Taring Pemutus Sisik',
                icon: 'blades' as GameIconId,
                formatProgress: (lv: number) =>
                  lv >= 8
                    ? `MAKS: +${lv * 10}% Attack Damage dasar untuk semua wadah.`
                    : `Saat ini: +${lv * 10}% ATK → Lv.${lv + 1}: +${(lv + 1) * 10}% Attack Damage dasar.`,
                baseCost: 22,
              },
              {
                key: 'shardLv' as const,
                title: 'Resonansi Kristal Jiwa',
                icon: 'lightning' as GameIconId,
                formatProgress: (lv: number) =>
                  lv >= 8
                    ? `MAKS: +${lv * 15}% perolehan Soul Shard dari semua monster & Boss.`
                    : `Saat ini: +${lv * 15}% Shard → Lv.${lv + 1}: +${(lv + 1) * 15}% perolehan Soul Shard.`,
                baseCost: 20,
              },
              {
                key: 'potionLv' as const,
                title: 'Kantung Ramuan Darah',
                icon: 'potion' as GameIconId,
                formatProgress: (lv: number) =>
                  lv >= 8
                    ? `MAKS: +${lv} botol Ramuan Merah ekstra setiap memulai ekspedisi.`
                    : `Saat ini: +${lv} botol → Lv.${lv + 1}: +${lv + 1} botol Ramuan Merah awal.`,
                baseCost: 30,
              },
            ].map((up) => {
              const lv = save.permUpgrades[up.key];
              const cost = up.baseCost + lv * 16;
              return (
                <div key={up.key} className="option-row-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                    <GameIconImg icon={up.icon} size={36} />
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.94rem' }}>
                        {up.title} <span style={{ color: '#44ddff' }}>Lv.{lv}/8</span>
                      </strong>
                      <small style={{ color: '#cde4f7', fontSize: '0.78rem' }}>
                        {up.formatProgress(lv)}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-action-primary"
                    disabled={save.soulShards < cost || lv >= 8}
                    onClick={() => {
                      sfx.playLevelUp();
                      setSave((prev) => ({
                        ...prev,
                        soulShards: prev.soulShards - cost,
                        permUpgrades: {
                          ...prev.permUpgrades,
                          [up.key]: prev.permUpgrades[up.key] + 1,
                        },
                      }));
                    }}
                  >
                    {lv >= 8 ? 'MAKS' : `TEMPA (${cost}S)`}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
          <button
            type="button"
            className="btn-action-primary"
            onClick={() => startExpedition()}
          >
            BERANGKAT KE DUNGEON &gt;&gt;
          </button>
        </div>
      </NativeModal>

      {/* =====================================================
          MODAL 2: 3-CARD ROGUELITE RELIC PICKER + PEDAGANG EMAS
          ===================================================== */}
      <NativeModal open={modal === 'upgrade3'} preventDismiss>
        {(() => {
          const offers =
            hud.shopOffers.length > 0
              ? hud.shopOffers
              : engineRef.current?.getShopOffers() ?? [];
          const rerollOffer = offers.find((o) => o.id === 'reroll');
          const itemOffers = offers.filter((o) => o.id !== 'reroll');
          return (
            <>
              <div className="modal-header compact-modal-head">
                <div>
                  <small>
                    RUANGAN BERSIH · LV.{hud.level} · EMAS TERSEDIA {hud.gold}G
                  </small>
                  <h2>PILIH 1 PUSAKA &amp; BELANJA EMAS</h2>
                </div>
                {rerollOffer && (
                  <button
                    type="button"
                    className="btn-action-secondary"
                    disabled={rerollOffer.soldOut || hud.gold < rerollOffer.cost}
                    onClick={() => handleShopBuy('reroll', '3 Kartu Relik diacak ulang!')}
                  >
                    {rerollOffer.soldOut
                      ? 'ACAK HABIS'
                      : `ACAK (${rerollOffer.cost}G · ${rerollOffer.stockTag})`}
                  </button>
                )}
              </div>

              <div className="choices-grid">
                {upgradeChoices.map((card) => {
                  const owned = engineRef.current?.getAcquiredCards() ?? [];
                  const synergyUnlock = getSynergyPartnerHint(card.id, owned);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`choice-card ${card.rarity}`}
                      onClick={() => {
                        setModal(null);
                        engineRef.current?.applyUpgradeCard(card.id);
                        persistEngineCheckpoint(engineRef.current);
                      }}
                    >
                      <div>
                        <div className="choice-card-top">
                          <GameIconImg icon={getRelicIconForCard(card.id)} size={42} />
                          <div>
                            <span className="choice-cat">{card.category}</span>
                            <h3>{card.name}</h3>
                          </div>
                        </div>
                        {synergyUnlock && (
                          <div className="synergy-unlock-badge">
                            <Zap size={12} /> MEMBUKA SINERGI: {synergyUnlock}
                          </div>
                        )}
                        <p>{card.desc}</p>
                      </div>
                      <span className="choice-pick-tag">SERAP RELIK &gt;&gt;</span>
                    </button>
                  );
                })}
              </div>

              {/* Pedagang Dungeon: Limited Stock per Room + Escalating Run Costs! */}
              <div className="merchant-strip">
                <div className="merchant-head">
                  <strong>PEDAGANG BAWAH TANAH (STOK TERBATAS)</strong>
                  <span className="loot-gold">Saldo Emas: {hud.gold}G</span>
                </div>
                {shopToast && <small className="shop-toast">{shopToast}</small>}
                <div className="merchant-grid">
                  {itemOffers.map((offer) => (
                    <button
                      key={offer.id}
                      type="button"
                      className={`merchant-btn ${offer.soldOut ? 'sold-out' : ''}`}
                      disabled={offer.soldOut || hud.gold < offer.cost}
                      onClick={() => handleShopBuy(offer.id, `${offer.label} berhasil dibeli!`)}
                    >
                      <div className="merchant-btn-top">
                        <GameIconImg icon={SHOP_ICON_MAP[offer.id]} size={24} />
                        <em className="merchant-stock-tag">{offer.stockTag}</em>
                      </div>
                      <b>{offer.label}</b>
                      <div className="merchant-btn-foot">
                        <small>{offer.subLabel}</small>
                        <span>{offer.soldOut ? 'HABIS' : `${offer.cost}G`}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          );
        })()}
      </NativeModal>

      {/* =====================================================
          MODAL 3: D20 CURSED ALTAR / MIMIC FATE ENCOUNTER
          ===================================================== */}
      <NativeModal open={modal === 'd20'} preventDismiss>
        <div className="modal-header">
          <div>
            <small>{activeD20.subtitle}</small>
            <h2>{activeD20.title}</h2>
          </div>
        </div>

        <div className="d20-stage">
          <D20DieSvg value={d20Value} rolling={d20Rolling} />
          <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5, color: '#d5e8fa' }}>
            {activeD20.desc}
          </p>

          {d20ResultMsg ? (
            <div
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 9,
                background: d20ResultMsg.won
                  ? 'rgba(22, 101, 52, 0.55)'
                  : 'rgba(127, 29, 29, 0.55)',
                border: `1.5px solid ${d20ResultMsg.won ? '#4ade80' : '#ff6b6b'}`,
              }}
            >
              <strong style={{ display: 'block', fontSize: '1.02rem', marginBottom: 4 }}>
                {d20ResultMsg.raw === 20
                  ? 'CRITICAL NAT 20! TAKDIR SEMPURNA!'
                  : d20ResultMsg.won
                    ? `SUKSES! (${d20ResultMsg.raw} + ${d20ResultMsg.bonus} = ${d20ResultMsg.total} vs DC ${activeD20.dc})`
                    : `GAGAL! (${d20ResultMsg.raw} + ${d20ResultMsg.bonus} = ${d20ResultMsg.total} vs DC ${activeD20.dc})`}
              </strong>
              <p style={{ margin: '0 0 8px', fontSize: '0.8rem', color: '#e6f4ff' }}>
                {getD20OutcomeCopy(activeD20.id, d20ResultMsg.won)}
              </p>
              <button
                type="button"
                className="btn-action-primary"
                onClick={() => {
                  const won = d20ResultMsg.won;
                  setModal(null);
                  engineRef.current?.applyD20Outcome(
                    won ? 'roll_win' : 'roll_fail',
                    activeD20.id
                  );
                  if (engineRef.current) {
                    const deltaShards = engineRef.current.consumeUnbankedShards();
                    if (deltaShards > 0) {
                      setSave((prev) => ({ ...prev, soulShards: prev.soulShards + deltaShards }));
                    }
                    persistEngineCheckpoint(engineRef.current);
                  }
                }}
              >
                MASUKI SARANG BOSS NAGA &gt;&gt;
              </button>
            </div>
          ) : (
            <div className="d20-options">
              <button
                type="button"
                disabled={d20Rolling}
                className="option-row-card"
                style={{ flexDirection: 'column', alignItems: 'flex-start' }}
                onClick={() => {
                  setModal(null);
                  engineRef.current?.applyD20Outcome('safe', activeD20.id);
                  if (engineRef.current) {
                    const deltaShards = engineRef.current.consumeUnbankedShards();
                    if (deltaShards > 0) {
                      setSave((prev) => ({ ...prev, soulShards: prev.soulShards + deltaShards }));
                    }
                    persistEngineCheckpoint(engineRef.current);
                  }
                }}
              >
                <strong style={{ color: '#44ddff' }}>{activeD20.safeLabel}</strong>
                <small style={{ color: '#c4dcf2', fontSize: '0.78rem' }}>
                  {activeD20.safeDesc}
                </small>
              </button>

              <button
                type="button"
                disabled={d20Rolling}
                className="option-row-card selected"
                style={{ flexDirection: 'column', alignItems: 'flex-start' }}
                onClick={handleRollD20}
              >
                <strong style={{ color: '#ffce38' }}>{activeD20.rollLabel}</strong>
                <small style={{ color: '#ffe8a3', fontSize: '0.78rem' }}>
                  {activeD20.rollDesc}
                </small>
              </button>
            </div>
          )}
        </div>
      </NativeModal>

      {/* =====================================================
          MODAL 3B: CAMPAIGN VICTORY (FLOOR 3 DRAGON CONQUERED!)
          ===================================================== */}
      <NativeModal open={modal === 'victory'} preventDismiss>
        {victorySummary && (
          <>
            <div className="modal-header">
              <div>
                <small>KEMENANGAN EKSPEDISI · TAHTA NAGA DITAKLUKKAN!</small>
                <h2>RAJA NAGA PURBA TUMBANG!</h2>
              </div>
            </div>

            <div className="summary-stats-grid">
              <div className="summary-stat-box">
                <span>Waktu</span>
                <b>{formatRunClock(victorySummary.runTimeSec)}</b>
              </div>
              <div className="summary-stat-box">
                <span>Level · Kill</span>
                <b>
                  LV.{victorySummary.level} · {victorySummary.kills}
                </b>
              </div>
              <div className="summary-stat-box">
                <span>Skor Akhir</span>
                <b>{victorySummary.score.toLocaleString('id-ID')}</b>
              </div>
              <div className="summary-stat-box" style={{ borderTopColor: '#ffce38' }}>
                <span>Soul Shard</span>
                <b style={{ color: '#ffce38' }}>+{victorySummary.shardsEarned}</b>
              </div>
            </div>

            <div className="skill-callout-box" style={{ marginBottom: 14 }}>
              <strong>Ekspedisi Berhasil Ditamatkan!</strong>
              Kamu menaklukkan Lantai 1–3 dengan <b>{VESSELS[victorySummary.vesselId].name}</b>.
              Kamu boleh mengklaim kemenangan sekarang, atau menguji batas build-mu di{' '}
              <b>Mode Tanpa Batas (Lantai 4+)</b>!
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-action-secondary"
                onClick={() => quitToHome(true)}
              >
                KLAIM KEMENANGAN &amp; KE MARKAS
              </button>
              <button
                type="button"
                className="btn-action-primary"
                onClick={() => {
                  setModal(null);
                  engineRef.current?.continueEndless();
                  persistEngineCheckpoint(engineRef.current);
                }}
              >
                LANJUT MODE TANPA BATAS (L.4+) &gt;&gt;
              </button>
            </div>
          </>
        )}
      </NativeModal>

      {/* =====================================================
          MODAL 4: DEATH -> ALTAR REINKARNASI SUMMARY
          ===================================================== */}
      <NativeModal open={modal === 'death_reincarnate'} preventDismiss>
        {deathSummary && (
          <>
            <div className="modal-header">
              <div>
                <small>WADAH HANCUR · JIWA KEMBALI KE ALTAR</small>
                <h2>REINKARNASI SIKLUS #{save.cycle}</h2>
              </div>
            </div>

            <p style={{ margin: '0 0 8px', fontSize: '0.84rem', color: '#ffb4c0' }}>
              Penyebab Gugur: <b>{deathSummary.cause}</b> (Lantai {deathSummary.floor}-
              {deathSummary.room} · {formatRunClock(deathSummary.runTimeSec)})
            </p>

            <div className="summary-stats-grid">
              <div className="summary-stat-box">
                <span>Level · Lantai</span>
                <b>
                  LV.{deathSummary.level} · {deathSummary.floor}-{deathSummary.room}
                </b>
              </div>
              <div className="summary-stat-box">
                <span>Musuh Tewas</span>
                <b>{deathSummary.kills}</b>
              </div>
              <div className="summary-stat-box">
                <span>Skor Run</span>
                <b>{deathSummary.score.toLocaleString('id-ID')}</b>
              </div>
              <div className="summary-stat-box" style={{ borderTopColor: '#ffce38' }}>
                <span>Soul Shard</span>
                <b style={{ color: '#ffce38' }}>+{deathSummary.shardsEarned}</b>
              </div>
            </div>

            <div className="skill-callout-box" style={{ marginBottom: 12 }}>
              <strong>
                {deathSummary.kills > 0
                  ? `Total Tabungan: ${save.soulShards} Soul Shard`
                  : 'Belum Ada Musuh yang Tumbang (0 Shard)'}
              </strong>
              {deathSummary.kills > 0
                ? 'Kumpulkan Shard dari Elit, Mini-Boss, dan Boss Naga untuk membuka Wadah Tier II/III di Altar!'
                : 'Tip: Geser menjauhi peluru lalu tekan ELAK / Space saat peluru mendekat untuk memicu PARRY pantulan petir!'}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-action-secondary"
                onClick={() => quitToHome(true)}
              >
                MENU UTAMA
              </button>
              <button
                type="button"
                className="btn-action-secondary"
                onClick={() => {
                  setInMatch(false);
                  setAltarTab('vessels');
                  setModal('altar');
                }}
              >
                BUKA ALTAR EVOLUSI ({save.soulShards}S)
              </button>
              <button
                type="button"
                className="btn-action-primary"
                onClick={() => startExpedition()}
              >
                REINKARNASI LAGI &gt;&gt;
              </button>
            </div>
          </>
        )}
      </NativeModal>

      {/* =====================================================
          MODAL 5: PAUSE MENU (WITH SAFE EXIT CONFIRMATION)
          ===================================================== */}
      <NativeModal open={modal === 'pause'} onClose={resumeMatch}>
        <div className="modal-header">
          <div>
            <small>
              EKSPEDISI DIJEDA · LANTAI {hud.floor}-{hud.room} · {formatRunClock(hud.runTimeSec)}
            </small>
            <h2>ISTIRAHAT SEJENAK</h2>
          </div>
          <button type="button" className="close-btn" onClick={resumeMatch} aria-label="Lanjutkan">
            <X size={20} />
          </button>
        </div>

        <div className="summary-stats-grid" style={{ marginTop: 0 }}>
          <div className="summary-stat-box">
            <span>Level · XP</span>
            <b>
              LV.{hud.level} ({hud.xp}/{hud.xpToNext})
            </b>
          </div>
          <div className="summary-stat-box">
            <span>ATK · CRIT</span>
            <b>
              {hud.atkPct}% · {hud.critPct}%
            </b>
          </div>
          <div className="summary-stat-box">
            <span>Kecepatan</span>
            <b>{hud.spdPct}%</b>
          </div>
          <div className="summary-stat-box">
            <span>Skor</span>
            <b>{hud.score.toLocaleString('id-ID')}</b>
          </div>
        </div>

        <div className="skill-callout-box" style={{ marginBottom: 14 }}>
          <strong>Wadah Aktif: {activeVesselDef.name}</strong>
          Skill Warisan: <b>{activeInheritedDef.name}</b> · Berkah: <b>{activeBlessingDef.name}</b>
        </div>

        {confirmExit ? (
          <div className="exit-confirm-box">
            <p>
              <b>Simpan &amp; Kembali ke Markas?</b> Progress ekspedisi ini akan <b>disimpan otomatis</b>{' '}
              agar bisa dilanjutkan kapan saja (tidak dihitung sebagai kematian).
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-action-secondary"
                onClick={() => setConfirmExit(false)}
              >
                BATAL
              </button>
              <button
                type="button"
                className="btn-action-danger"
                onClick={() => quitToHome(true)}
              >
                AKHIRI RUN
              </button>
              <button
                type="button"
                className="btn-action-primary"
                onClick={() => quitToHome(false)}
              >
                SIMPAN &amp; KE MARKAS
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn-action-secondary"
              onClick={() => setConfirmExit(true)}
            >
              SIMPAN / KE MARKAS
            </button>
            <button
              type="button"
              className="btn-action-secondary"
              onClick={() => startExpedition()}
            >
              <RotateCcw size={15} style={{ marginRight: 5, verticalAlign: '-2px' }} />
              ULANGI SIKLUS
            </button>
            <button type="button" className="btn-action-primary" onClick={resumeMatch}>
              <Play size={15} style={{ marginRight: 5, verticalAlign: '-2px' }} />
              LANJUTKAN (ESC)
            </button>
          </div>
        )}
      </NativeModal>

      {/* =====================================================
          MODAL 6: PANDUAN & SINERGI ELEMEN
          ===================================================== */}
      <NativeModal open={modal === 'guide'} onClose={() => setModal(null)}>
        <div className="modal-header">
          <div>
            <small>BUKU TAKTIK PENJARA NAGA</small>
            <h2>KONTROL & SINERGI LINGKUNGAN</h2>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={() => setModal(null)}
            aria-label="Tutup panduan"
          >
            <X size={20} />
          </button>
        </div>

        <div className="list-stack">
          <div className="skill-callout-box">
            <strong>Kontrol, Kunci Target Prioritas &amp; ELAK SEMPURNA (PARRY!)</strong>
            Geser layar / <b>WASD</b> untuk bergerak. <b>Ketuk langsung musuh</b> (atau tombol{' '}
            <b>FOKUS / Tab / R</b>) untuk mengunci target prioritas (+15% DMG). Tekan{' '}
            <b>ELAK / PARRY (Space)</b> saat serangan mendekat untuk memicu <b>Bullet-Time</b>,
            memecahkan <b>Segel Perisai Boss</b> seketika, dan meretakkan zirah musuh (<b>+50% DMG</b>)!
          </div>
          <div className="skill-callout-box" style={{ borderLeftColor: '#ffce38' }}>
            <strong style={{ color: '#ffce38' }}>
              Peringkat Gaya (D–SSS) & Mode Amuk + 4 Evolusi Sinergi Rahasia
            </strong>
            Rangkai kombo hingga Rank <b>S / SS / SSS</b> untuk mengaktifkan <b>Mode Amuk</b> (+40%
            ATK & kecepatan serangan). Gabungkan 2 Relik tertentu untuk membuka Evolusi Rahasia:{' '}
            <b>Badai Petir Magma</b> (Konduktor Petir + Inti Bara/Mahkota Bintang),{' '}
            <b>Guncangan Gravitasi</b> (Palu Gravitasi + Proyektil Kembar),{' '}
            <b>Pemburu Darah Abadi</b> (Taring Vampir + Rune Penembus), dan{' '}
            <b>Dewa Kilat Hampa</b> (Sepatu Kilat + Kristal Mana).
          </div>
          <div className="skill-callout-box" style={{ borderLeftColor: '#44ddff' }}>
            <strong style={{ color: '#44ddff' }}>
              Jebakan Arena, Tong Mesiu, Jurang Lava & Sinergi Lantai
            </strong>
            Tembak <b>Tong Mesiu</b> untuk ledakan berantai, hindari <b>Duri Besi</b> &{' '}
            <b>Menara Api Putar</b>, dan dorong musuh jatuh ke <b>Jurang Lava</b> untuk eliminasi
            instan! Petir menyetrum genangan air, Api menyulut minyak, dan hantaman ke dinding/pilar
            memicu <b>WALL SLAM (+150% DMG)</b>.
          </div>
          <div className="skill-callout-box" style={{ borderLeftColor: '#ff4d6d' }}>
            <strong style={{ color: '#ff4d6d' }}>
              AI Taktis 10× Lebih Ganas & Boss Naga Purba 3 Fase
            </strong>
            Musuh mengepung dari sisi samping, membaca arah larimu, menembak laser sniper, hingga
            teleportasi di belakangmu! Di Ruang 2 hadir <b>Mini-Boss Berlapis Baja</b>, dan di Ruang
            3 Boss Naga mengamuk dalam <b>3 Fase</b> (Fase 3 memancarkan Laser X-Inferno!).
          </div>
        </div>
      </NativeModal>

      {/* =====================================================
          MODAL 7: KRONIK SIKLUS & RIWAYAT REINKARNASI
          ===================================================== */}
      <NativeModal open={modal === 'chronicle'} onClose={() => setModal(null)}>
        <div className="modal-header">
          <div>
            <small>CATATAN JIWA ABADI · SKOR TERTINGGI {save.highScore.toLocaleString('id-ID')}</small>
            <h2>KRONIK REINKARNASI</h2>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={() => setModal(null)}
            aria-label="Tutup kronik"
          >
            <X size={20} />
          </button>
        </div>

        {save.history.length === 0 ? (
          <p style={{ color: '#abc7e2', fontSize: '0.88rem' }}>
            Belum ada siklus tercatat. Mulai ekspedisi pertamamu untuk mengukir sejarah reinkarnasi!
          </p>
        ) : (
          <div className="list-stack">
            {save.history.map((h) => (
              <div key={h.id} className="option-row-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <VesselBadgeSvg vesselId={h.vesselId} size={36} />
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.88rem' }}>
                      Siklus #{h.cycle} · {VESSELS[h.vesselId].name} (Lantai {h.floor})
                    </strong>
                    <small style={{ color: '#a9c6e2', fontSize: '0.75rem' }}>
                      {h.cause} · {h.kills} kill · +{h.shardsEarned} Shard
                    </small>
                  </div>
                </div>
                <b style={{ fontFamily: 'var(--font-display)', color: '#ffce38' }}>
                  {h.score.toLocaleString('id-ID')}
                </b>
              </div>
            ))}
          </div>
        )}
      </NativeModal>

      {/* =====================================================
          MODAL 8: RENAME PLAYER CALLSIGN
          ===================================================== */}
      <NativeModal open={modal === 'rename'} onClose={() => setModal(null)}>
        <div className="modal-header">
          <div>
            <small>IDENTITAS JIWA</small>
            <h2>UBAH NAMA PANGGILAN</h2>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={() => setModal(null)}
            aria-label="Tutup"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = nameDraft.trim().slice(0, 16) || 'JiwaTersesat';
            setSave((prev) => ({ ...prev, playerName: clean }));
            setModal(null);
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
        >
          <input
            type="text"
            value={nameDraft}
            maxLength={16}
            onChange={(e) => setNameDraft(e.target.value)}
            aria-label="Nama panggilan pemain"
            style={{
              flex: 1,
              minWidth: 180,
              minHeight: 46,
              padding: '8px 14px',
              borderRadius: 9,
              border: '1.5px solid #5988b5',
              background: '#09192e',
              fontSize: '1rem',
              fontWeight: 700,
              userSelect: 'text',
              WebkitUserSelect: 'text',
            }}
          />
          <button type="submit" className="btn-action-primary">
            SIMPAN NAMA
          </button>
        </form>
      </NativeModal>
    </>
  );
};
