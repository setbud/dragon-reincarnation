import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ActiveRunCheckpoint,
  ElementType,
  PermanentUpgrades,
  VESSELS,
  VesselId,
} from '../data/vessels';
import { sfx } from './audio';
import {
  AnimatedRigUserData,
  animateRigLimbs,
  buildDragonBossMesh,
  buildEnemyMesh,
  buildVesselMesh,
  EnemyKind,
} from './meshes3d';
import {
  createAnimatedLavaShaderMaterial,
  createDungeonEnvironmentMap,
  createOilPuddleTexture,
  createPortalVortexShaderMaterial,
  createWaterPuddleTexture,
  getCarvedWallPBR,
  getDungeonFloorPBR,
  getExplosiveBarrelTexture,
  getRuneMedallionTexture,
  getScorchDecalTexture,
  getSlashArcTexture,
  getSummonSigilTexture,
  getTorchHaloTexture,
} from './textures3d';

export interface ShopOffer {
  id: 'reroll' | 'potion' | 'aegis' | 'whetstone' | 'soul_seal';
  label: string;
  subLabel: string;
  cost: number;
  soldOut: boolean;
  stockTag: string;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  level: number;
  xp: number;
  xpToNext: number;
  runTimeSec: number;
  endlessMode: boolean;
  focusedName: string | null;
  shopOffers: ShopOffer[];
  ultCharge: number; // 0..100
  dashCooldownPct: number; // 0..1
  potions: number;
  floor: number;
  room: number; // 1..3
  killsInRoom: number;
  totalEnemiesInRoom: number;
  totalKills: number;
  gold: number;
  shardsEarned: number;
  score: number;
  combo: number;
  comboRank: string; // D, C, B, A, S, SS, SSS
  frenzyActive: boolean;
  comboTimerPct: number; // 0..1
  atkPct: number;
  spdPct: number;
  critPct: number;
  roomCurse: string | null;
  synergies: string[];
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    telegraphing: boolean;
    phase: number;
  } | null;
  bannerText: string | null;
  bannerTone: 'info' | 'warn' | 'perfect';
  portalReady: boolean;
  undyingAvailable: boolean;
}

export interface RunEndSummary {
  floor: number;
  room: number;
  level: number;
  runTimeSec: number;
  score: number;
  kills: number;
  gold: number;
  shardsEarned: number;
  vesselId: VesselId;
  inheritedSkillId: string | null;
  acquiredCards: string[];
  cause: string;
  victory?: boolean;
}

export interface GameWorldCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRoomCleared: (info: { floor: number; room: number; wasBoss: boolean }) => void;
  onCampaignVictory: (summary: RunEndSummary) => void;
  onPlayerDied: (summary: RunEndSummary) => void;
  onPlayerAction?: (action: 'move' | 'dash' | 'ult') => void;
}

interface Pillar {
  x: number;
  z: number;
  radius: number;
  mesh: THREE.Object3D;
}

interface BoxWall {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  isChasm: boolean;
  mesh: THREE.Group;
}

interface ExplosiveBarrel {
  x: number;
  z: number;
  alive: boolean;
  mesh: THREE.Group;
}

interface SpikeTrap {
  x: number;
  z: number;
  phase: number;
  active: boolean;
  spikesGroup: THREE.Group;
  warnRim: THREE.Mesh;
  hitCooldown: number;
}

interface FlameTurret {
  x: number;
  z: number;
  angle: number;
  fireTimer: number;
  headMesh: THREE.Object3D;
}

interface EnemyMortar {
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  damage: number;
  isWildStorm?: boolean;
  fillMesh: THREE.Mesh;
  rimMesh: THREE.Mesh;
}

interface FloorPool {
  kind: 'water' | 'oil';
  x: number;
  z: number;
  radius: number;
  mesh: THREE.Mesh;
  normalTex: THREE.Texture;
  activeTex: THREE.Texture;
  ignitedTimer: number;
  electrifiedTimer: number;
  tickTimer: number;
}

interface ManaCrystal {
  x: number;
  z: number;
  alive: boolean;
  mesh: THREE.Group;
}

interface SummonPortal {
  x: number;
  z: number;
  kind: EnemyKind;
  isElite: boolean;
  timer: number;
  mesh: THREE.Mesh;
}

interface LootOrb {
  kind: 'gold' | 'shard' | 'heart' | 'xp';
  value: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  mesh: THREE.Mesh;
}

interface SlashVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ShockwaveVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface LightningVfx {
  line: THREE.Line;
  life: number;
}

interface EnemyUnit {
  id: number;
  kind: EnemyKind | 'dragon_boss';
  isBoss: boolean;
  isMiniBoss?: boolean;
  isElite?: boolean;
  bossPhase?: number;
  isAlly: boolean;
  name: string;
  x: number;
  z: number;
  kbVx: number;
  kbVz: number;
  radius: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  speed: number;
  atk: number;
  range: number;
  flankSide: number; // -1 or +1 pincer flanking
  attackCooldown: number;
  specialTimer: number;
  blinkCooldown: number;
  chargeWindup: number;
  chargeTimer: number;
  chargeDirX: number;
  chargeDirZ: number;
  stealthTimer: number;
  snipeWindup: number;
  snipeAngle: number;
  telegraphLine?: THREE.Mesh;
  stunTimer: number;
  armorBrokenTimer?: number;
  slowTimer?: number;
  burnTimer: number;
  poisonTimer: number;
  dotTick: number;
  flashTimer: number;
  allyLife: number;
  dead?: boolean;
  mesh: THREE.Group;
  hpBg?: THREE.Mesh;
  hpFill?: THREE.Mesh;
  stunRing?: THREE.Mesh;
  shieldOrb?: THREE.Mesh;
  telegraphState?: {
    mode: 'none' | 'windup';
    pattern: 'breath' | 'meteors' | 'x_beam';
    timer: number;
    duration: number;
    angle: number;
    targets: { x: number; z: number; r: number }[];
    meshes: THREE.Mesh[];
  };
  nextSkillTimer?: number;
}

interface Projectile {
  fromPlayer: boolean;
  deflected?: boolean;
  splitting?: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  element: ElementType;
  knockback: number;
  pierce: number;
  hitIds: Set<number>;
  life: number;
  leavesAcidPool?: boolean;
  mesh: THREE.Mesh;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  worldX: number;
  worldY: number;
  worldZ: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

type CurseId = 'none' | 'meteor_rain' | 'blood_frenzy' | 'wild_storm' | 'powder_kegs';

const ARENA_HALF_X = 10.6;
const ARENA_HALF_Z = 12.2;

export class GameWorld3D {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private inkCtx: CanvasRenderingContext2D;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rafId = 0;
  private lastTime = 0;
  private elapsedSim = 0;
  private paused = true;
  private disposed = false;

  // Time dilation / Game Feel Juice!
  private hitStopTimer = 0;
  private bulletTimeTimer = 0;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#44ddff';

  // Groups & Dynamic Shaders
  private arenaGroup = new THREE.Group();
  private entitiesGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private lavaShaderMats: THREE.ShaderMaterial[] = [];
  private portalShaderMat!: THREE.ShaderMaterial;
  private portalRing!: THREE.Mesh;
  private targetReticle!: THREE.Mesh;
  private playerRing!: THREE.Mesh;
  private frenzyAura!: THREE.Mesh;
  private torches: { light: THREE.PointLight; flame: THREE.Mesh; halo: THREE.Sprite; phase: number }[] = [];
  private ambientEmbers!: THREE.Points;

  // Run Config & Player State
  private vesselId: VesselId = 'goblin';
  private inheritedSkillId: string | null = 'gelatinous_body';
  private blessingId = 'storm_conduit';
  private perm: PermanentUpgrades = { hpLv: 0, atkLv: 0, shardLv: 0, potionLv: 0 };
  private acquiredCards: string[] = [];
  private activeSynergies: string[] = [];

  private playerMesh!: THREE.Group;
  private playerX = 0;
  private playerZ = 7.8;
  private playerVx = 0;
  private playerVz = 0;
  private playerAngle = Math.PI;
  private hp = 120;
  private maxHp = 120;
  private shield = 0;
  private maxShield = 0;
  private ultCharge = 45;
  private potions = 2;
  private attackTimer = 0;
  private attackCount = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private parryWindowTimer = 0; // Active window for Perfect Deflect!
  private invulnTimer = 0;
  private undyingAvailable = true;
  private meteorTimer = 4.0;
  private curseHazardTimer = 3.2;
  private swingAnim = 0;
  private gemStreak = 0;
  private gemStreakTimer = 0;

  // Progression
  private floor = 1;
  private room = 1;
  private currentLayoutName = 'KORIDOR JEBAKAN DURI';
  private roomCurse: CurseId = 'none';
  private roomCurseLabel: string | null = null;
  private portalOpen = false;
  private roomTransitionLocked = false;
  private wavePending = 0;
  private killsInRoom = 0;
  private totalEnemiesInRoom = 0;
  private totalKills = 0;
  private gold = 0;
  private shardsEarned = 0;
  private bankedShards = 0;
  private score = 0;
  private runLevel = 1;
  private runXp = 0;
  private xpToNext = 55;
  private runElapsedSec = 0;
  private shopAtkBonus = 0;
  private roomShopBought = new Set<string>();
  private runShopCounts: Record<string, number> = {};
  private endlessMode = false;
  private focusedEnemyId: number | null = null;
  private thunderOrbTimer = 2.6;
  private pointerDownTime = 0;
  private pointerMovedDist = 0;
  private combo = 0;
  private comboTimer = 0;
  private lastDamageCause = 'Gugur di Penjara Naga Purba';

  // Entities
  private nextEnemyId = 1;
  private pillars: Pillar[] = [];
  private boxWalls: BoxWall[] = [];
  private barrels: ExplosiveBarrel[] = [];
  private spikeTraps: SpikeTrap[] = [];
  private flameTurrets: FlameTurret[] = [];
  private mortars: EnemyMortar[] = [];
  private summonPortals: SummonPortal[] = [];
  private lootOrbs: LootOrb[] = [];
  private slashEffects: SlashVfx[] = [];
  private shockwaves: ShockwaveVfx[] = [];
  private lightningArcs: LightningVfx[] = [];
  private pools: FloorPool[] = [];
  private crystals: ManaCrystal[] = [];
  private enemies: EnemyUnit[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle3D[] = [];
  private floatTexts: FloatingText[] = [];

  // Camera shake & Banner
  private shakeIntensity = 0;
  private bannerText: string | null = null;
  private bannerTone: 'info' | 'warn' | 'perfect' = 'info';
  private bannerTimer = 0;
  private hudSyncTimer = 0;

  // Input state
  private keys = new Set<string>();
  private pointerActive = false;
  private pointerId = -1;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyCurrX = 0;
  private joyCurrY = 0;
  private joyVecX = 0;
  private joyVecZ = 0;

  constructor(
    private worldCanvas: HTMLCanvasElement,
    private inkCanvas: HTMLCanvasElement,
    private callbacks: GameWorldCallbacks
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: worldCanvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    const ctx = inkCanvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.inkCtx = ctx;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b121e);
    this.scene.fog = new THREE.FogExp2(0x0b121e, 0.012);
    this.scene.environment = createDungeonEnvironmentMap(this.renderer);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 110);
    this.scene.add(this.arenaGroup, this.entitiesGroup, this.fxGroup);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.18,
      0.24,
      0.92
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.setupLightingAndBaseArena();
    this.rebuildArenaGeometry(false);
    this.rebuildPlayerRig();
    this.handleResize();
    this.bindInputs();

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private setupLightingAndBaseArena(): void {
    const hemi = new THREE.HemisphereLight(0x9ecaff, 0x261822, 1.35);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe6bd, 2.25);
    sun.position.set(11, 22, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 56;
    const d = 18;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    const rimFill = new THREE.DirectionalLight(0x4cc9f0, 0.85);
    rimFill.position.set(-14, 10, -12);
    this.scene.add(rimFill);

    // Target reticle, Player ground ring & Frenzy Overdrive aura!
    this.targetReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.94, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffcf38,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.targetReticle.rotation.x = -Math.PI / 2;
    this.targetReticle.position.y = 0.05;
    this.targetReticle.visible = false;
    this.fxGroup.add(this.targetReticle);

    this.playerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.95, 32),
      new THREE.MeshBasicMaterial({
        color: 0x44ddff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.playerRing.rotation.x = -Math.PI / 2;
    this.playerRing.position.y = 0.04;
    this.fxGroup.add(this.playerRing);

    this.frenzyAura = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.32, 6),
      new THREE.MeshBasicMaterial({
        color: 0xff9f1c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.frenzyAura.rotation.x = -Math.PI / 2;
    this.frenzyAura.position.y = 0.045;
    this.fxGroup.add(this.frenzyAura);

    // Floating atmospheric 3D dungeon embers / dust motes
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 1] = 0.4 + Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.ambientEmbers = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xffbe55,
        size: 0.14,
        transparent: true,
        opacity: 0.62,
      })
    );
    this.scene.add(this.ambientEmbers);
  }

  private disposeGroupChildren(grp: THREE.Group): void {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
          for (const mat of mats) {
            // Dispose per-mesh materials without destroying shared cached CanvasTextures
            mat.dispose();
          }
        }
      });
    }
  }

  private rebuildArenaGeometry(isBossRoom: boolean): void {
    this.disposeGroupChildren(this.arenaGroup);
    this.torches = [];
    this.lavaShaderMats = [];
    this.pillars = [];
    this.boxWalls = [];
    this.barrels = [];
    this.spikeTraps = [];
    this.flameTurrets = [];
    this.pools = [];
    this.crystals = [];

    const biome: 'crypt' | 'magma' | 'temple' =
      this.floor >= 3 ? 'temple' : this.floor === 2 ? 'magma' : 'crypt';
    const bgHex = biome === 'temple' ? 0x100a1f : biome === 'magma' ? 0x1a0c0e : 0x0b121e;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.0115);

    const floorPBR = getDungeonFloorPBR(biome);
    const wallPBR = getCarvedWallPBR();

    // Main FBM + Voronoi Normal-Mapped Stone Flagstone Floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF_X * 2 + 2.2, 0.8, ARENA_HALF_Z * 2 + 2.2),
      new THREE.MeshStandardMaterial({
        map: floorPBR.map,
        normalMap: floorPBR.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: floorPBR.roughnessMap,
        roughness: 0.85,
        metalness: 0.14,
      })
    );
    floor.position.y = -0.4;
    floor.receiveShadow = true;
    this.arenaGroup.add(floor);

    // Carved Ancient Gold/Ember Magic Circle in Arena Center
    const centerSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 7.6),
      new THREE.MeshBasicMaterial({
        map: getRuneMedallionTexture(isBossRoom || biome === 'magma'),
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    );
    centerSeal.rotation.x = -Math.PI / 2;
    centerSeal.position.y = 0.025;
    this.arenaGroup.add(centerSeal);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      normalMap: wallPBR.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: biome === 'temple' ? 0x8e7aa8 : biome === 'magma' ? 0x9e746a : 0x8899ad,
      roughness: 0.62,
      metalness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: biome === 'magma' || isBossRoom ? 0x8f4e2a : 0x4b5c73,
      roughness: 0.36,
      metalness: 0.72,
    });

    const wallH = 2.7;
    const northL = new THREE.Mesh(new THREE.BoxGeometry(8.5, wallH, 1.3), wallMat);
    northL.position.set(-7.1, wallH / 2, -ARENA_HALF_Z - 0.65);
    northL.castShadow = true;
    northL.receiveShadow = true;
    const northR = northL.clone();
    northR.position.x = 7.1;

    const southWall = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF_X * 2 + 2.6, 1.0, 1.2),
      wallMat
    );
    southWall.position.set(0, 0.5, ARENA_HALF_Z + 0.6);

    const westWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, wallH, ARENA_HALF_Z * 2 + 2.4),
      wallMat
    );
    westWall.position.set(-ARENA_HALF_X - 0.65, wallH / 2, 0);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    const eastWall = westWall.clone();
    eastWall.position.x = ARENA_HALF_X + 0.65;

    this.arenaGroup.add(northL, northR, southWall, westWall, eastWall);

    // North Gothic Portal Archway with Live GLSL Swirling Vortex Shader!
    const archPillarGeo = new THREE.CylinderGeometry(0.65, 0.78, 4.4, 10);
    const archL = new THREE.Mesh(archPillarGeo, wallMat);
    archL.position.set(-2.45, 2.2, -ARENA_HALF_Z - 0.5);
    archL.castShadow = true;
    const archR = archL.clone();
    archR.position.x = 2.45;
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.92, 1.65), trimMat);
    archTop.position.set(0, 4.45, -ARENA_HALF_Z - 0.5);
    this.arenaGroup.add(archL, archR, archTop);

    // Crimson Dragon Tapestry Banners flanking North Wall!
    const bannerMat = new THREE.MeshStandardMaterial({
      color: isBossRoom ? 0x991b1b : 0x7f1d1d,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });
    [-4.8, 4.8].forEach((bx) => {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.1), bannerMat);
      cloth.position.set(bx, 1.65, -ARENA_HALF_Z + 0.05);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 8), trimMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(bx, 2.68, -ARENA_HALF_Z + 0.06);
      this.arenaGroup.add(cloth, rod);
    });

    this.portalShaderMat = createPortalVortexShaderMaterial();
    const portalPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), this.portalShaderMat);
    portalPlane.position.set(0, 1.9, -ARENA_HALF_Z - 0.25);
    this.arenaGroup.add(portalPlane);

    this.portalRing = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.88, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38e2f6,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.portalRing.rotation.x = -Math.PI / 2;
    this.portalRing.position.set(0, 0.06, -ARENA_HALF_Z + 1.15);
    this.arenaGroup.add(this.portalRing);

    // Outer abyssal gothic spires in distance fog
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 2.2, 20, 8),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      tower.position.set(side * (16.5 + (i % 3) * 3.5), -2, -16 + i * 5.2);
      this.arenaGroup.add(tower);
    }

    // Flickering Wall Braziers with Volumetric Additive Halo Sprites!
    const haloTex = getTorchHaloTexture();
    const torchCoords: [number, number][] = [
      [-ARENA_HALF_X + 0.22, -6.4],
      [-ARENA_HALF_X + 0.22, 4.6],
      [ARENA_HALF_X - 0.22, -6.4],
      [ARENA_HALF_X - 0.22, 4.6],
    ];
    torchCoords.forEach(([tx, tz], idx) => {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.22, 0.45, 8), trimMat);
      bowl.position.set(tx, 2.15, tz);
      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: 0xffcc55 })
      );
      flame.position.set(tx, 2.58, tz);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: isBossRoom ? 0xff6b35 : 0xffaa44,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.82,
        })
      );
      halo.position.set(tx, 2.65, tz);
      halo.scale.set(2.8, 2.8, 1);

      const light = new THREE.PointLight(isBossRoom ? 0xff5a26 : 0xff9933, 5.2, 16);
      light.position.set(tx * 0.85, 3.1, tz);
      this.arenaGroup.add(bowl, flame, halo, light);
      this.torches.push({ light, flame, halo, phase: idx * 1.7 });
    });

    // 5 Distinct Architectural Layouts
    type LayoutId =
      | 'labyrinth_spikes'
      | 'chasm_bridges'
      | 'totem_barrels'
      | 'sunken_ring'
      | 'boss_sanctum';
    const nonBossLayouts: LayoutId[] = [
      'labyrinth_spikes',
      'chasm_bridges',
      'totem_barrels',
      'sunken_ring',
    ];
    const layout: LayoutId = isBossRoom
      ? 'boss_sanctum'
      : nonBossLayouts[(this.floor * 2 + this.room - 3 + 40) % nonBossLayouts.length];

    const layoutTitles: Record<LayoutId, string> = {
      labyrinth_spikes: 'KORIDOR JEBAKAN DURI & TONG MESIU',
      chasm_bridges: 'JEMBATAN JURANG MAGMA & TOTEM API',
      totem_barrels: 'AULA TOTEM BERPUTAR & GUDANG MESIU',
      sunken_ring: 'ARENA CINCIN KAWAH LAVA',
      boss_sanctum: 'KUIL TAKHTA NAGA PURBA',
    };
    this.currentLayoutName = layoutTitles[layout];

    const addPillar = (px: number, pz: number) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.42, 8), trimMat);
      base.position.y = 0.21;
      base.castShadow = true;
      base.receiveShadow = true;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 2.4, 12), wallMat);
      col.position.y = 1.42;
      col.castShadow = true;
      col.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.76, 0.38, 8), trimMat);
      cap.position.y = 2.75;
      cap.castShadow = true;
      const brazierGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({
          color: isBossRoom || biome === 'magma' ? 0xff8033 : 0x52eeff,
          emissive: isBossRoom || biome === 'magma' ? 0xff4500 : 0x00c8ff,
          emissiveIntensity: 2.2,
        })
      );
      brazierGem.position.y = 3.16;
      pGroup.add(base, col, cap, brazierGem);
      this.arenaGroup.add(pGroup);
      this.pillars.push({ x: px, z: pz, radius: 1.02, mesh: pGroup });
    };

    const addStoneDividerOrChasm = (
      bx: number,
      bz: number,
      w: number,
      d: number,
      isChasm: boolean
    ) => {
      const g = new THREE.Group();
      g.position.set(bx, 0, bz);
      if (isChasm) {
        // Organic jagged volcanic fissure / void rift blended seamlessly into stone floor (ZERO black rectangular frame!)
        const lavaShader = createAnimatedLavaShaderMaterial(biome === 'temple');
        this.lavaShaderMats.push(lavaShader);
        const pit = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.9, d + 0.9), lavaShader);
        pit.rotation.x = -Math.PI / 2;
        pit.position.y = 0.02;
        g.add(pit);
      } else {
        const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(w, 1.72, d), wallMat);
        mainBlock.position.y = 0.86;
        mainBlock.castShadow = true;
        mainBlock.receiveShadow = true;
        // Carved stone cornice cap + gilded dungeon inlay strip so top faces look architectural!
        const topStone = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.2, d + 0.16), wallMat);
        topStone.position.y = 1.82;
        topStone.castShadow = true;
        topStone.receiveShadow = true;
        const rimTrim = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.24, 0.09, d + 0.24),
          trimMat
        );
        rimTrim.position.y = 1.72;
        const runeInlay = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.28, w - 0.55), 0.035, Math.max(0.28, d - 0.55)),
          new THREE.MeshStandardMaterial({
            color: biome === 'magma' ? 0xff7733 : 0x3cc8ff,
            emissive: biome === 'magma' ? 0xff4500 : 0x0b7aa8,
            emissiveIntensity: 0.75,
            roughness: 0.35,
            metalness: 0.5,
          })
        );
        runeInlay.position.y = 1.93;
        g.add(mainBlock, rimTrim, topStone, runeInlay);
      }
      this.arenaGroup.add(g);
      this.boxWalls.push({ x: bx, z: bz, halfW: w * 0.5, halfD: d * 0.5, isChasm, mesh: g });
    };

    // Sculpted Curved Wooden-Stave Explosive Powder Keg!
    const barrelTex = getExplosiveBarrelTexture();
    const barrelProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.4, 0.02),
      new THREE.Vector2(0.5, 0.34),
      new THREE.Vector2(0.52, 0.54),
      new THREE.Vector2(0.5, 0.76),
      new THREE.Vector2(0.4, 1.02),
      new THREE.Vector2(0.0, 1.04),
    ];
    const barrelGeo = new THREE.LatheGeometry(barrelProfile, 16);
    const barrelMat = new THREE.MeshStandardMaterial({
      map: barrelTex,
      roughness: 0.48,
      metalness: 0.24,
    });

    const addBarrel = (bx: number, bz: number) => {
      const g = new THREE.Group();
      g.position.set(bx, 0, bz);
      const body = new THREE.Mesh(barrelGeo, barrelMat);
      body.castShadow = true;
      body.receiveShadow = true;
      const fuseSpark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffe066,
          emissive: 0xff6b00,
          emissiveIntensity: 2.8,
        })
      );
      fuseSpark.position.y = 1.18;
      g.add(body, fuseSpark);
      this.arenaGroup.add(g);
      this.barrels.push({ x: bx, z: bz, alive: true, mesh: g });
    };

    const addSpikeTrap = (sx: number, sz: number, phaseOffset: number) => {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, 0.08, 2.15),
        new THREE.MeshStandardMaterial({ color: 0x253042, metalness: 0.82, roughness: 0.32 })
      );
      plate.position.set(sx, 0.04, sz);
      plate.receiveShadow = true;

      const warnRim = new THREE.Mesh(
        new THREE.RingGeometry(0.98, 1.14, 4),
        new THREE.MeshBasicMaterial({
          color: 0xff922b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.24,
        })
      );
      warnRim.rotation.x = -Math.PI / 2;
      warnRim.rotation.z = Math.PI / 4;
      warnRim.position.set(sx, 0.09, sz);

      const spikesGroup = new THREE.Group();
      spikesGroup.position.set(sx, -0.45, sz);
      const spikeMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.92,
        roughness: 0.14,
      });
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.74, 5), spikeMat);
          sp.position.set(ix * 0.56, 0.37, iz * 0.56);
          spikesGroup.add(sp);
        }
      }
      this.arenaGroup.add(plate, warnRim, spikesGroup);
      this.spikeTraps.push({
        x: sx,
        z: sz,
        phase: phaseOffset,
        active: false,
        spikesGroup,
        warnRim,
        hitCooldown: 0,
      });
    };

    const addFlameTurret = (tx: number, tz: number, startAngle = 0) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 1.18, 8), wallMat);
      base.position.set(tx, 0.59, tz);
      base.castShadow = true;
      const head = new THREE.Group();
      head.position.set(tx, 1.52, tz);
      const obelisk = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), trimMat);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff922b,
          emissive: 0xff4500,
          emissiveIntensity: 2.6,
        })
      );
      core.position.y = 0.56;
      head.add(obelisk, core);
      this.arenaGroup.add(base, head);
      this.pillars.push({ x: tx, z: tz, radius: 0.92, mesh: head });
      this.flameTurrets.push({ x: tx, z: tz, angle: startAngle, fireTimer: 1.35, headMesh: head });
    };

    if (layout === 'labyrinth_spikes') {
      addStoneDividerOrChasm(-4.8, -2.2, 5.0, 1.35, false);
      addStoneDividerOrChasm(4.8, 2.2, 5.0, 1.35, false);
      addPillar(4.8, -4.8);
      addPillar(-4.8, 4.8);
      addSpikeTrap(0, 0, 0);
      addSpikeTrap(-1.8, -5.2, 1.2);
      addSpikeTrap(1.8, 4.6, 2.2);
      addBarrel(-2.2, 2.0);
      addBarrel(2.4, -2.2);
      addBarrel(0, -6.2);
    } else if (layout === 'chasm_bridges') {
      addStoneDividerOrChasm(-4.6, -0.4, 4.4, 2.6, true);
      addStoneDividerOrChasm(4.6, -0.4, 4.4, 2.6, true);
      addFlameTurret(0, -4.4, 0.4);
      addPillar(-6.8, -5.8);
      addPillar(6.8, -5.8);
      addBarrel(-8.4, -0.4);
      addBarrel(8.4, -0.4);
      addBarrel(0, 2.8);
    } else if (layout === 'totem_barrels') {
      addFlameTurret(-4.4, -1.6, 0);
      addFlameTurret(4.4, -1.6, Math.PI * 0.5);
      addSpikeTrap(0, 1.6, 0.5);
      addSpikeTrap(0, -4.8, 1.8);
      addBarrel(-1.8, -1.6);
      addBarrel(1.8, -1.6);
      addBarrel(-6.8, 3.6);
      addBarrel(6.8, 3.6);
    } else if (layout === 'sunken_ring') {
      addStoneDividerOrChasm(0, -0.4, 2.8, 2.8, true);
      addPillar(-6.4, -5.2);
      addPillar(6.4, -5.2);
      addPillar(-6.4, 4.2);
      addPillar(6.4, 4.2);
      addSpikeTrap(-4.8, -0.6, 0.4);
      addSpikeTrap(4.8, -0.6, 1.8);
      addBarrel(0, 4.2);
      addBarrel(-3.8, -6.4);
      addBarrel(3.8, -6.4);
    } else {
      addPillar(-5.8, -3.5);
      addPillar(5.8, -3.5);
      addPillar(-5.8, 4.2);
      addPillar(5.8, 4.2);
      addSpikeTrap(-3.2, 4.2, 0.3);
      addSpikeTrap(3.2, 4.2, 1.9);
      addBarrel(-8.2, 1.2);
      addBarrel(8.2, 1.2);
      addBarrel(-4.2, -7.2);
      addBarrel(4.2, -7.2);
    }

    // Extra barrels if Powder Keg Curse rolled!
    if (this.roomCurse === 'powder_kegs') {
      addBarrel(-3.4, 5.4);
      addBarrel(3.4, 5.4);
      addBarrel(0, -2.8);
    }

    // Organic Elemental Floor Pools
    const poolConfigs: { kind: 'water' | 'oil'; x: number; z: number; r: number }[] = isBossRoom
      ? [
          { kind: 'oil', x: -3.2, z: 0.4, r: 2.35 },
          { kind: 'water', x: 3.4, z: 0.6, r: 2.35 },
          { kind: 'oil', x: 0, z: -4.8, r: 2.15 },
        ]
      : layout === 'sunken_ring'
        ? [
            { kind: 'water', x: -5.6, z: -0.6, r: 2.1 },
            { kind: 'oil', x: 5.6, z: -0.6, r: 2.1 },
          ]
        : [
            { kind: 'water', x: -3.4, z: -3.8, r: 2.2 },
            { kind: 'oil', x: 3.6, z: -3.6, r: 2.15 },
            { kind: this.room % 2 === 0 ? 'water' : 'oil', x: 0, z: 4.8, r: 2.05 },
          ];

    const waterNormalTex = createWaterPuddleTexture(false);
    const waterElectroTex = createWaterPuddleTexture(true);
    const oilNormalTex = createOilPuddleTexture(false);
    const oilIgnitedTex = createOilPuddleTexture(true);

    poolConfigs.forEach((cfg) => {
      const normalTex = cfg.kind === 'water' ? waterNormalTex : oilNormalTex;
      const activeTex = cfg.kind === 'water' ? waterElectroTex : oilIgnitedTex;
      const mat = new THREE.MeshStandardMaterial({
        map: normalTex,
        roughness: cfg.kind === 'water' ? 0.08 : 0.14,
        metalness: cfg.kind === 'water' ? 0.3 : 0.65,
        transparent: true,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(new THREE.PlaneGeometry(cfg.r * 2.35, cfg.r * 2.35), mat);
      disc.rotation.x = -Math.PI / 2;
      disc.rotation.z = cfg.x * 0.7;
      disc.position.set(cfg.x, 0.038, cfg.z);
      disc.receiveShadow = true;
      this.arenaGroup.add(disc);
      this.pools.push({
        kind: cfg.kind,
        x: cfg.x,
        z: cfg.z,
        radius: cfg.r,
        mesh: disc,
        normalTex,
        activeTex,
        ignitedTimer: 0,
        electrifiedTimer: 0,
        tickTimer: 0,
      });
    });

    // Glowing Cyan Mana Crystals
    const crystalSpots: [number, number][] = [
      [-8.2, -1.2],
      [8.2, -1.2],
      [0, -7.8],
    ];
    crystalSpots.forEach(([cx, cz]) => {
      const cg = new THREE.Group();
      cg.position.set(cx, 0, cz);
      const cMat = new THREE.MeshStandardMaterial({
        color: 0x52f2ff,
        emissive: 0x00c8ff,
        emissiveIntensity: 2.0,
        roughness: 0.12,
      });
      const mainSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), cMat);
      mainSpire.scale.set(0.8, 1.75, 0.8);
      mainSpire.position.y = 0.85;
      const subSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), cMat);
      subSpire.scale.set(0.8, 1.4, 0.8);
      subSpire.position.set(0.32, 0.55, 0.18);
      subSpire.rotation.z = -0.35;
      cg.add(mainSpire, subSpire);
      this.arenaGroup.add(cg);
      this.crystals.push({ x: cx, z: cz, alive: true, mesh: cg });
    });
  }

  public startNewRun(opts: {
    vesselId: VesselId;
    inheritedSkillId: string | null;
    blessingId: string;
    permUpgrades: PermanentUpgrades;
  }): void {
    this.vesselId = opts.vesselId;
    this.inheritedSkillId = opts.inheritedSkillId;
    this.blessingId = opts.blessingId;
    this.perm = opts.permUpgrades;
    this.acquiredCards = [];
    this.activeSynergies = [];

    const v = VESSELS[this.vesselId];
    let baseHp = v.stats.hp + this.perm.hpLv * 22;
    if (this.blessingId === 'immortal_chalice') baseHp = Math.round(baseHp * 1.25);

    this.maxHp = baseHp;
    this.hp = baseHp;
    this.ultCharge = 45;
    this.potions = 2 + this.perm.potionLv + (this.blessingId === 'immortal_chalice' ? 1 : 0);
    this.floor = 1;
    this.room = 1;
    this.totalKills = 0;
    this.gold = 0;
    this.shardsEarned = 0;
    this.bankedShards = 0;
    this.score = 0;
    this.runLevel = 1;
    this.runXp = 0;
    this.xpToNext = 55;
    this.runElapsedSec = 0;
    this.shopAtkBonus = 0;
    this.roomShopBought.clear();
    this.runShopCounts = {};
    this.endlessMode = false;
    this.focusedEnemyId = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.undyingAvailable = this.hasInherited('undying_will');
    this.paused = false;

    this.rebuildPlayerRig();
    this.enterRoom(1, 1);
  }

  public resumeFromCheckpoint(cp: ActiveRunCheckpoint, permUpgrades: PermanentUpgrades): void {
    this.vesselId = cp.vesselId;
    this.inheritedSkillId = cp.inheritedSkillId;
    this.blessingId = cp.blessingId;
    this.perm = permUpgrades;
    this.acquiredCards = [...cp.acquiredCards];
    this.recomputeSynergies();
    this.maxHp = cp.maxHp;
    this.hp = Math.max(20, cp.hp);
    this.shield = cp.shield;
    this.maxShield = cp.maxShield;
    this.potions = cp.potions;
    this.ultCharge = cp.ultCharge;
    this.gold = cp.gold;
    this.shardsEarned = cp.shardsEarned;
    this.bankedShards = cp.bankedShards;
    this.score = cp.score;
    this.totalKills = cp.totalKills;
    this.runLevel = cp.runLevel;
    this.runXp = cp.runXp;
    this.xpToNext = cp.xpToNext;
    this.runElapsedSec = cp.runElapsedSec;
    this.shopAtkBonus = cp.shopAtkBonus;
    this.runShopCounts = { ...(cp.shopCounts || {}) };
    this.roomShopBought.clear();
    this.endlessMode = cp.endlessMode;
    this.focusedEnemyId = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.undyingAvailable = this.hasInherited('undying_will');
    this.paused = false;

    this.rebuildPlayerRig();
    this.enterRoom(cp.floor, cp.room);
  }

  public exportCheckpoint(nextFloor = this.floor, nextRoom = this.room): ActiveRunCheckpoint {
    return {
      vesselId: this.vesselId,
      inheritedSkillId: this.inheritedSkillId,
      blessingId: this.blessingId,
      floor: nextFloor,
      room: nextRoom,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      potions: this.potions,
      ultCharge: Math.floor(this.ultCharge),
      gold: this.gold,
      shardsEarned: this.shardsEarned,
      bankedShards: this.bankedShards,
      score: Math.round(this.score),
      totalKills: this.totalKills,
      runLevel: this.runLevel,
      runXp: this.runXp,
      xpToNext: this.xpToNext,
      runElapsedSec: Math.round(this.runElapsedSec),
      shopAtkBonus: this.shopAtkBonus,
      shopCounts: { ...this.runShopCounts },
      endlessMode: this.endlessMode,
      acquiredCards: [...this.acquiredCards],
      savedAt: Date.now(),
    };
  }

  public consumeUnbankedShards(): number {
    const delta = Math.max(0, this.shardsEarned - this.bankedShards);
    this.bankedShards = this.shardsEarned;
    return delta;
  }

  public getAcquiredCards(): string[] {
    return [...this.acquiredCards];
  }

  public cycleFocusTarget(): void {
    const candidates = this.enemies
      .filter((e) => !e.isAlly && !e.dead && e.hp > 0)
      .sort((a, b) => {
        if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
        return (
          Math.hypot(a.x - this.playerX, a.z - this.playerZ) -
          Math.hypot(b.x - this.playerX, b.z - this.playerZ)
        );
      });
    if (candidates.length === 0) {
      this.focusedEnemyId = null;
      this.pushHudSnapshot();
      return;
    }
    const curIdx = candidates.findIndex((c) => c.id === this.focusedEnemyId);
    const next = curIdx < 0 ? candidates[0] : curIdx + 1 < candidates.length ? candidates[curIdx + 1] : null;
    this.focusedEnemyId = next ? next.id : null;
    if (next) {
      sfx.playCoin();
      this.addFloatingText(next.x, next.isBoss ? 3.4 : 2.2, next.z, 'TARGET DIKUNCI!', '#ff4d6d', 1.05);
    }
    this.pushHudSnapshot();
  }

  private tryTapFocusAtScreen(clientX: number, clientY: number): void {
    const rect = this.worldCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const proj = new THREE.Vector3();
    let best: EnemyUnit | null = null;
    let bestPx = 56;
    for (const e of this.enemies) {
      if (e.isAlly || e.dead || e.hp <= 0) continue;
      proj.set(e.x, e.isBoss ? 1.8 : 1.1, e.z).project(this.camera);
      if (proj.z >= 1) continue;
      const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(clientX - sx, clientY - sy);
      const hitAllowance = e.isBoss ? 72 : 52;
      if (d < Math.min(bestPx, hitAllowance)) {
        bestPx = d;
        best = e;
      }
    }
    if (best) {
      this.focusedEnemyId = this.focusedEnemyId === best.id ? null : best.id;
      if (this.focusedEnemyId !== null) {
        sfx.playCoin();
        this.addFloatingText(best.x, best.isBoss ? 3.4 : 2.2, best.z, 'TARGET DIKUNCI!', '#ff4d6d', 1.05);
      }
      this.pushHudSnapshot();
    }
  }

  public abortRun(): void {
    this.paused = true;
    this.roomTransitionLocked = true;
    this.clearRoomEntities();
    this.floatTexts = [];
    this.pointerActive = false;
    this.keys.clear();
  }

  public continueEndless(): void {
    this.endlessMode = true;
    this.roomTransitionLocked = false;
    this.undyingAvailable = this.hasInherited('undying_will');
    this.healPlayer(Math.round(this.maxHp * 0.35));
    this.paused = false;
    this.enterRoom(this.floor + 1, 1);
  }

  public getShopOffers(): ShopOffer[] {
    const cnt = (k: string) => this.runShopCounts[k] || 0;
    const inRoom = (k: string) => this.roomShopBought.has(k);
    const rerollRoomCnt = this.runShopCounts['reroll_room'] || 0;
    return [
      {
        id: 'reroll',
        label: 'Acak Ulang Relik',
        subLabel: 'Ganti 3 kartu',
        cost: 30 + cnt('reroll') * 25,
        soldOut: rerollRoomCnt >= 2,
        stockTag: `${Math.max(0, 2 - rerollRoomCnt)}/2 ruang`,
      },
      {
        id: 'potion',
        label: '+1 Ramuan Merah',
        subLabel: 'Maks 5 botol',
        cost: 45 + cnt('potion') * 25,
        soldOut: inRoom('potion') || this.potions >= 5,
        stockTag: this.potions >= 5 ? 'PENUH' : inRoom('potion') ? 'HABIS' : '1/ruang',
      },
      {
        id: 'aegis',
        label: '+25 HP & Perisai',
        subLabel: 'Tempa zirah',
        cost: 55 + cnt('aegis') * 45,
        soldOut: inRoom('aegis') || cnt('aegis') >= 4,
        stockTag: cnt('aegis') >= 4 ? 'MAKS 4/4' : inRoom('aegis') ? 'HABIS' : `${cnt('aegis')}/4 run`,
      },
      {
        id: 'whetstone',
        label: 'Asah Bilah (+10% ATK)',
        subLabel: 'Tajamkan senjata',
        cost: 65 + cnt('whetstone') * 50,
        soldOut: inRoom('whetstone') || cnt('whetstone') >= 4,
        stockTag:
          cnt('whetstone') >= 4 ? 'MAKS 4/4' : inRoom('whetstone') ? 'HABIS' : `${cnt('whetstone')}/4 run`,
      },
      {
        id: 'soul_seal',
        label: 'Segel Kristal Jiwa',
        subLabel: '+6 Shard & +50% Ult',
        cost: 125,
        soldOut: cnt('soul_seal') >= 1,
        stockTag: cnt('soul_seal') >= 1 ? 'TERBELI 1/1' : '1x / Run',
      },
    ];
  }

  public purchaseShopItem(
    itemId: 'potion' | 'whetstone' | 'aegis' | 'soul_seal' | 'reroll'
  ): boolean {
    const offer = this.getShopOffers().find((o) => o.id === itemId);
    if (!offer || offer.soldOut || this.gold < offer.cost) return false;

    this.gold -= offer.cost;
    this.runShopCounts[itemId] = (this.runShopCounts[itemId] || 0) + 1;
    if (itemId === 'reroll') {
      this.runShopCounts['reroll_room'] = (this.runShopCounts['reroll_room'] || 0) + 1;
    } else {
      this.roomShopBought.add(itemId);
    }

    sfx.playCoin();
    if (itemId === 'potion') {
      this.potions = Math.min(5, this.potions + 1);
    } else if (itemId === 'whetstone') {
      this.shopAtkBonus += 0.1;
    } else if (itemId === 'aegis') {
      this.maxHp += 25;
      this.hp = Math.min(this.maxHp, this.hp + 25);
      this.maxShield += 25;
      this.shield += 25;
    } else if (itemId === 'soul_seal') {
      this.shardsEarned += 6;
      this.ultCharge = Math.min(100, this.ultCharge + 50);
    }
    this.pushHudSnapshot();
    return true;
  }

  private gainXp(amount: number): void {
    if (amount <= 0) return;
    this.runXp += amount;
    let leveled = false;
    while (this.runXp >= this.xpToNext) {
      this.runXp -= this.xpToNext;
      this.runLevel += 1;
      this.xpToNext = Math.round(55 + (this.runLevel - 1) * 45);
      this.maxHp += 10;
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.14));
      leveled = true;
    }
    if (leveled) {
      sfx.playLevelUp();
      this.spawnShockwave(this.playerX, this.playerZ, 4.4, '#44ddff');
      // Single clean HUD notification (NO duplicate 3D + HUD double "NAIK LEVEL"!)
      this.showBanner(`NAIK LEVEL LV.${this.runLevel} · +8% ATK & +10 MAX HP!`, 'perfect', 2.0);
    }
  }

  private rebuildPlayerRig(): void {
    if (this.playerMesh) this.entitiesGroup.remove(this.playerMesh);
    this.playerMesh = buildVesselMesh(this.vesselId, this.inheritedSkillId);
    this.entitiesGroup.add(this.playerMesh);
    const v = VESSELS[this.vesselId];
    (this.playerRing.material as THREE.MeshBasicMaterial).color.set(v.tint);
  }

  private hasInherited(skillId: string): boolean {
    return (
      this.inheritedSkillId === skillId ||
      VESSELS[this.vesselId].inheritedSkill.id === skillId
    );
  }

  private hasCard(cardId: string): boolean {
    return this.acquiredCards.includes(cardId);
  }

  private recomputeSynergies(): void {
    const prevCount = this.activeSynergies.length;
    const next: string[] = [];
    if (this.hasCard('chain_arc') && (this.hasCard('oil_igniter') || this.hasCard('meteor_crown'))) {
      next.push('BADAI PETIR MAGMA');
    }
    if (this.hasCard('wall_breaker') && this.hasCard('twin_fang')) {
      next.push('GUNCANGAN GRAVITASI');
    }
    if (this.hasCard('crimson_fang') && this.hasCard('piercing_rune')) {
      next.push('PEMBURU DARAH ABADI');
    }
    if (this.hasCard('phantom_boots') && this.hasCard('mana_harvester')) {
      next.push('DEWA KILAT HAMPA');
    }
    this.activeSynergies = next;
    if (next.length > prevCount) {
      sfx.playSynergyEvolve();
      this.showBanner(`EVOLUSI SINERGI AKTIF: ${next[next.length - 1]}!`, 'perfect', 3.4);
    }
  }

  public applyUpgradeCard(cardId: string): void {
    sfx.playLevelUp();
    if (cardId === 'mastery_atk') {
      this.shopAtkBonus += 0.14;
    } else if (cardId === 'mastery_vitality') {
      this.maxHp += 35;
      this.hp = Math.min(this.maxHp, this.hp + 45);
    } else if (cardId === 'mastery_fortune') {
      this.gold += 75;
      this.potions = Math.min(5, this.potions + 1);
    } else {
      if (!this.acquiredCards.includes(cardId)) {
        this.acquiredCards.push(cardId);
      }
      if (cardId === 'aegis_ward') {
        this.maxHp += 45;
        this.hp = Math.min(this.maxHp, this.hp + 45);
      } else if (cardId === 'greed_crown') {
        this.gold += 70;
        this.shardsEarned += 10;
      }
    }
    this.recomputeSynergies();
    this.advanceToNextRoom();
  }

  public applyD20Outcome(mode: 'safe' | 'roll_win' | 'roll_fail', eventId: string): void {
    if (mode === 'safe') {
      if (eventId === 'blood_dragon_altar') {
        this.healPlayer(Math.round(this.maxHp * 0.35));
        this.shardsEarned += 6;
      } else if (eventId === 'chained_royal_chest') {
        this.gold += 65;
        this.potions = Math.min(5, this.potions + 1);
      } else if (eventId === 'obsidian_anvil') {
        this.shopAtkBonus += 0.1;
        this.maxShield += 40;
        this.shield += 40;
      } else if (eventId === 'dragon_gambler_shrine') {
        this.gold += 70;
        this.healPlayer(Math.round(this.maxHp * 0.25));
      } else {
        this.healPlayer(Math.round(this.maxHp * 0.5));
        this.potions = Math.min(5, this.potions + 1);
      }
      sfx.playCoin();
    } else if (mode === 'roll_win') {
      sfx.playLevelUp();
      if (eventId === 'blood_dragon_altar') {
        if (!this.hasCard('dragon_slayer')) this.acquiredCards.push('dragon_slayer');
        else this.shopAtkBonus += 0.25;
        this.shardsEarned += 15;
      } else if (eventId === 'chained_royal_chest') {
        this.gold += 120;
        this.shardsEarned += 18;
        if (!this.hasCard('twin_fang')) this.acquiredCards.push('twin_fang');
        else this.shopAtkBonus += 0.2;
      } else if (eventId === 'obsidian_anvil') {
        this.shopAtkBonus += 0.24;
        if (!this.hasCard('parry_riposte')) this.acquiredCards.push('parry_riposte');
        else this.maxShield += 50;
      } else if (eventId === 'dragon_gambler_shrine') {
        this.gold += 110;
        this.shardsEarned += 14;
        if (!this.hasCard('phantom_boots')) this.acquiredCards.push('phantom_boots');
        else this.shopAtkBonus += 0.18;
      } else {
        this.maxHp += 55;
        this.hp = Math.min(this.maxHp, this.hp + 55);
        this.ultCharge = 100;
        if (!this.hasCard('piercing_rune')) this.acquiredCards.push('piercing_rune');
        else this.shopAtkBonus += 0.2;
      }
      this.recomputeSynergies();
    } else {
      sfx.playHit(true);
      const lossRatio = eventId === 'abyssal_fountain' || eventId === 'obsidian_anvil' ? 0.18 : 0.2;
      this.hp = Math.max(15, Math.round(this.hp * (1 - lossRatio)));
      if (eventId === 'chained_royal_chest') this.gold += 40;
      else if (eventId === 'dragon_gambler_shrine') this.gold += 45;
      else if (eventId === 'obsidian_anvil') {
        this.maxShield += 35;
        this.shield += 35;
      } else if (eventId === 'abyssal_fountain') this.ultCharge = 100;
    }
    this.advanceToNextRoom();
  }

  public advanceToNextRoom(): void {
    this.paused = false;
    this.roomTransitionLocked = false;
    if (this.room < 3) {
      this.enterRoom(this.floor, this.room + 1);
    } else {
      this.undyingAvailable = this.hasInherited('undying_will');
      if (this.blessingId === 'immortal_chalice') this.potions += 1;
      this.healPlayer(Math.round(this.maxHp * 0.25));
      this.enterRoom(this.floor + 1, 1);
    }
  }

  private enterRoom(floor: number, room: number): void {
    this.floor = floor;
    this.room = room;
    this.portalOpen = false;
    this.roomTransitionLocked = false;
    this.focusedEnemyId = null;
    this.roomShopBought.clear();
    this.runShopCounts['reroll_room'] = 0;

    // Roll Dynamic Room Curse for high-adrenaline variety (Room 1-1 starts with Explosive Kegs!)
    const curses: { id: CurseId; label: string }[] = [
      { id: 'blood_frenzy', label: 'KUTUKAN BERSERKER: +30% ATK & SPEED MUSUH' },
      { id: 'meteor_rain', label: 'KUTUKAN HUJAN METEOR: WASPADAI KAWAH API!' },
      { id: 'wild_storm', label: 'KUTUKAN BADAI PETIR: KILAT MENYAMBAR ACAK!' },
      { id: 'powder_kegs', label: 'GUDANG MESIU: TONG PELEDAK EKSTRA DI ARENA!' },
    ];
    const pickedCurse =
      floor === 1 && room === 1
        ? curses[3]
        : curses[(floor * 3 + room + Math.floor(Math.random() * 2)) % curses.length];
    this.roomCurse = pickedCurse.id;
    this.roomCurseLabel = pickedCurse.label;
    this.curseHazardTimer = 3.6;

    this.clearRoomEntities();
    const isBossRoom = room === 3;
    this.rebuildArenaGeometry(isBossRoom);

    this.playerX = 0;
    this.playerZ = 6.6;
    this.playerVx = 0;
    this.playerVz = 0;
    this.playerAngle = Math.PI;
    this.invulnTimer = 1.25; // Fair opening grace window to read traps & place thumb!
    this.playerMesh.position.set(this.playerX, 0, this.playerZ);

    // Immediately snap camera to hero-centered heroic three-quarter view!
    const initAspect = this.worldCanvas.width / Math.max(1, this.worldCanvas.height);
    const initPortrait = initAspect < 0.88;
    this.camera.position.set(
      this.playerX * (initPortrait ? 0.36 : 0.46),
      initPortrait ? 16.4 : 13.6,
      this.playerZ * 0.78 + (initPortrait ? 14.4 : 12.2)
    );
    this.camera.lookAt(this.playerX * 0.42, 0.9, this.playerZ * 0.72 - 1.55);

    let roomShield = 0;
    if (this.hasInherited('heavy_counter')) roomShield += Math.round(this.maxHp * 0.25);
    if (this.hasCard('aegis_ward')) roomShield += 40;
    this.maxShield = roomShield;
    this.shield = roomShield;

    this.killsInRoom = 0;

    if (isBossRoom) {
      this.wavePending = 0;
      const guardCount = floor === 1 ? 2 : 4;
      this.totalEnemiesInRoom = 1 + guardCount;
      this.spawnDragonBoss(floor);
      this.spawnEnemy('cultist', -6.4, -5.6, false, floor >= 2);
      this.spawnEnemy('orc_brute', 6.4, -5.6, false, floor >= 2);
      if (guardCount >= 4) {
        this.spawnEnemy('bone_archer', -5.2, -1.8, false, true);
        this.spawnEnemy('shadow_stalker', 5.2, -1.8, false, false);
      }
      sfx.playDragonRoar();
      this.showBanner(`BOSS NAGA LANTAI ${floor} · ELAK/PARRY BALIKKAN BOLA API!`, 'warn', 3.4);
    } else if (room === 2) {
      // Room 2 features an ARMORED MINI-BOSS + tactical squad!
      const wave1Count = floor === 1 ? 3 : 4 + floor;
      const wave2Count = floor === 1 ? 3 : 4 + floor;
      this.totalEnemiesInRoom = wave1Count + wave2Count + 1;
      this.wavePending = wave2Count;
      this.spawnMiniBoss(floor);
      this.spawnWaveBatch(wave1Count, false);
      sfx.playDragonRoar();
      this.showBanner(`MINI-BOSS LANTAI ${floor}-2 · ${this.currentLayoutName}`, 'warn', 3.0);
    } else {
      // Smooth readable opening on Floor 1-1 (6 enemies: 3 + 3), ramping cleanly per floor!
      const wave1Count = floor === 1 ? 3 : 4 + floor;
      const wave2Count = floor === 1 ? 3 : 4 + floor;
      this.totalEnemiesInRoom = wave1Count + wave2Count;
      this.wavePending = wave2Count;
      this.spawnWaveBatch(wave1Count, false);
      this.showBanner(`LANTAI ${floor}-1 · ${this.currentLayoutName}`, 'info', 2.8);
    }

    this.pushHudSnapshot();
  }

  private clearRoomEntities(): void {
    this.enemies.forEach((e) => {
      this.entitiesGroup.remove(e.mesh);
      if (e.telegraphLine) this.fxGroup.remove(e.telegraphLine);
      if (e.telegraphState) e.telegraphState.meshes.forEach((m) => this.fxGroup.remove(m));
    });
    this.enemies = [];

    this.mortars.forEach((m) => {
      this.fxGroup.remove(m.fillMesh);
      this.fxGroup.remove(m.rimMesh);
    });
    this.mortars = [];

    this.summonPortals.forEach((sp) => this.fxGroup.remove(sp.mesh));
    this.summonPortals = [];

    this.lootOrbs.forEach((o) => this.fxGroup.remove(o.mesh));
    this.lootOrbs = [];

    this.slashEffects.forEach((s) => this.fxGroup.remove(s.mesh));
    this.slashEffects = [];

    this.shockwaves.forEach((sw) => this.fxGroup.remove(sw.mesh));
    this.shockwaves = [];

    this.lightningArcs.forEach((la) => this.fxGroup.remove(la.line));
    this.lightningArcs = [];

    this.projectiles.forEach((p) => this.fxGroup.remove(p.mesh));
    this.projectiles = [];

    this.particles.forEach((pt) => this.fxGroup.remove(pt.mesh));
    this.particles = [];
  }

  private getTierHpMult(): number {
    const t = VESSELS[this.vesselId].tier;
    return t === 1 ? 1.0 : t === 2 ? 1.24 : 1.5;
  }

  private getTierAtkMult(): number {
    const t = VESSELS[this.vesselId].tier;
    return t === 1 ? 1.0 : t === 2 ? 1.15 : 1.34;
  }

  private spawnWaveBatch(count: number, viaSummonPortals = true): void {
    // Progressive enemy archetype unlock across Floor 1-1 -> Floor 1-2 -> Floor 2+
    const kinds: EnemyKind[] =
      this.floor === 1 && this.room === 1
        ? ['orc_brute', 'bone_archer', 'orc_brute']
        : this.floor === 1
          ? ['orc_brute', 'bone_archer', 'cultist', 'shadow_stalker']
          : ['orc_brute', 'bone_archer', 'cultist', 'shadow_stalker', 'magma_golem'];

    for (let i = 0; i < count; i++) {
      const kind = kinds[(i + this.floor * 2 + this.room) % kinds.length];
      const ang = (i / Math.max(1, count)) * Math.PI * 1.65 - Math.PI * 0.82;
      const rawX = THREE.MathUtils.clamp(Math.sin(ang) * (5.6 + (i % 3) * 1.3), -8.8, 8.8);
      const rawZ = THREE.MathUtils.clamp(-8.6 + (i % 3) * 3.4, -9.8, 1.4);
      const safe = this.resolveArenaAndPillars(rawX, rawZ, 0.9);
      const isElite =
        this.floor === 1 && this.room === 1
          ? viaSummonPortals && i === 0
          : i === 0 || (this.floor >= 2 && i === count - 1);

      if (viaSummonPortals) {
        this.spawnSummonPortal(safe.x, safe.z, kind, isElite);
      } else {
        this.spawnEnemy(kind, safe.x, safe.z, false, isElite);
      }
    }
  }

  private spawnSummonPortal(x: number, z: number, kind: EnemyKind, isElite: boolean): void {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 2.5),
      new THREE.MeshBasicMaterial({
        map: getSummonSigilTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.055, z);
    this.fxGroup.add(mesh);
    this.summonPortals.push({ x, z, kind, isElite, timer: 0.95, mesh });
  }

  private spawnMiniBoss(floor: number): void {
    const safe = this.resolveArenaAndPillars(0, -6.4, 1.35);
    // 3 Completely Distinct Mini-Boss Archetypes rotating per floor!
    const variant = (floor - 1) % 3; // 0: Warden Obsidian, 1: Inkuisitor Badai, 2: Algojo Bayangan
    const rigKind: EnemyKind =
      variant === 0 ? 'magma_golem' : variant === 1 ? 'cultist' : 'shadow_stalker';
    const title =
      variant === 0
        ? `WARDEN OBSIDIAN · L.${floor}`
        : variant === 1
          ? `INKUISITOR BADAI · L.${floor}`
          : `ALGOJO BAYANGAN · L.${floor}`;
    const ringHex = variant === 0 ? 0xff4d6d : variant === 1 ? 0x38e2f6 : 0xc084fc;

    const mesh = buildEnemyMesh(rigKind);
    mesh.scale.setScalar(variant === 0 ? 1.65 : 1.75);
    mesh.position.set(safe.x, 0, safe.z);
    const bossRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.38, 24),
      new THREE.MeshBasicMaterial({ color: ringHex, side: THREE.DoubleSide })
    );
    bossRing.rotation.x = -Math.PI / 2;
    bossRing.position.y = 0.05;
    mesh.add(bossRing);
    this.entitiesGroup.add(mesh);

    const maxHp = Math.round(660 * (1 + (floor - 1) * 0.62) * this.getTierHpMult());
    this.enemies.push({
      id: this.nextEnemyId++,
      kind: rigKind,
      isBoss: true,
      isMiniBoss: true,
      isElite: true,
      bossPhase: 1,
      isAlly: false,
      name: title,
      x: safe.x,
      z: safe.z,
      kbVx: 0,
      kbVz: 0,
      radius: 1.38,
      hp: maxHp,
      maxHp,
      shieldHp: variant === 1 ? Math.round(maxHp * 0.28) : Math.round(maxHp * 0.14),
      speed: (variant === 2 ? 4.8 : variant === 1 ? 3.8 : 3.3) + (floor - 1) * 0.15,
      atk: Math.round((25 + (floor - 1) * 9) * this.getTierAtkMult()),
      range: variant === 1 ? 10.5 : 2.4,
      flankSide: 1,
      attackCooldown: 1.1,
      specialTimer: 2.4,
      blinkCooldown: 99,
      chargeWindup: 0,
      chargeTimer: 0,
      chargeDirX: 0,
      chargeDirZ: 1,
      stealthTimer: 0,
      snipeWindup: 0,
      snipeAngle: 0,
      stunTimer: 0,
      burnTimer: 0,
      poisonTimer: 0,
      dotTick: 0,
      flashTimer: 0,
      allyLife: 9999,
      mesh,
    });
  }

  private spawnEnemy(
    kind: EnemyKind,
    x: number,
    z: number,
    isAlly = false,
    isElite = false
  ): void {
    const mesh = buildEnemyMesh(kind);
    if (isElite && !isAlly) {
      mesh.scale.setScalar(1.26);
      const crownRing = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 0.92, 20),
        new THREE.MeshBasicMaterial({
          color: 0xffb82e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        })
      );
      crownRing.rotation.x = -Math.PI / 2;
      crownRing.position.y = 0.045;
      mesh.add(crownRing);
    }
    mesh.position.set(x, 0, z);
    this.entitiesGroup.add(mesh);

    const frenzyMult = this.roomCurse === 'blood_frenzy' && !isAlly ? 1.24 : 1;
    const scaleMult = (1 + (this.floor - 1) * 0.42) * (isElite ? 1.65 : 1) * (isAlly ? 1 : this.getTierHpMult());
    const statsByKind: Record<
      EnemyKind,
      { name: string; hp: number; spd: number; atk: number; range: number; r: number }
    > = {
      orc_brute: { name: 'Orc Berserker', hp: 108, spd: 4.15, atk: 18, range: 1.95, r: 0.76 },
      cultist: { name: 'Kultis Naga', hp: 88, spd: 3.35, atk: 19, range: 10.2, r: 0.64 },
      bone_archer: { name: 'Pemanah Sniper', hp: 80, spd: 3.65, atk: 16, range: 11.4, r: 0.6 },
      shadow_stalker: { name: 'Assassin Bayangan', hp: 96, spd: 5.55, atk: 21, range: 1.85, r: 0.6 },
      magma_golem: { name: 'Golem Magma', hp: 215, spd: 3.0, atk: 27, range: 2.25, r: 0.98 },
      ally_skeleton: { name: 'Ksatria Roh Sekutu', hp: 145, spd: 6.2, atk: 34, range: 1.9, r: 0.58 },
    };

    const st = statsByKind[kind];
    const maxHp = isAlly ? st.hp : Math.round(st.hp * scaleMult);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 0.15),
      new THREE.MeshBasicMaterial({ color: 0x091426, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.2, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.1),
      new THREE.MeshBasicMaterial({
        color: isAlly ? 0x38e2f6 : isElite ? 0xffbe2e : 0xff4d4d,
        side: THREE.DoubleSide,
      })
    );
    hpFill.position.set(0, 2.2, 0.01);
    mesh.add(hpBg, hpFill);

    const stunRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.58, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, side: THREE.DoubleSide })
    );
    stunRing.rotation.x = -Math.PI / 2;
    stunRing.position.y = 2.4;
    stunRing.visible = false;
    mesh.add(stunRing);

    const shieldOrb = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 14, 12),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      })
    );
    shieldOrb.position.y = 1.05;
    shieldOrb.visible = false;
    mesh.add(shieldOrb);

    const atkMult =
      (1 + (this.floor - 1) * 0.36) *
      (isElite ? 1.24 : 1) *
      frenzyMult *
      (isAlly ? 1 : this.getTierAtkMult());

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      isBoss: false,
      isElite,
      isAlly,
      name: isElite ? `${st.name} Elit` : st.name,
      x,
      z,
      kbVx: 0,
      kbVz: 0,
      radius: st.r * (isElite ? 1.15 : 1),
      hp: maxHp,
      maxHp,
      shieldHp: 0,
      speed: st.spd * (isElite ? 1.14 : 1) * frenzyMult,
      atk: isAlly ? Math.round(this.getEffectiveAtk() * 0.85) : Math.round(st.atk * atkMult),
      range: st.range,
      flankSide: this.nextEnemyId % 2 === 0 ? 1 : -1,
      attackCooldown: 0.95 + Math.random() * 0.65,
      specialTimer: 2.25 + Math.random() * 1.4,
      blinkCooldown: 4.5,
      chargeWindup: 0,
      chargeTimer: 0,
      chargeDirX: 0,
      chargeDirZ: 1,
      stealthTimer: 0,
      snipeWindup: 0,
      snipeAngle: 0,
      stunTimer: 0,
      burnTimer: 0,
      poisonTimer: 0,
      dotTick: 0,
      flashTimer: 0,
      allyLife: isAlly ? 14 : 9999,
      mesh,
      hpBg,
      hpFill,
      stunRing,
      shieldOrb,
    });
  }

  private spawnDragonBoss(floor: number): void {
    const campaignNames = [
      'IGNISVAR · NAGA BARA',
      'VOLTARYX · NAGA PETIR',
      'MALAKOR · RAJA KIAMAT',
    ];
    const endlessNames = [
      'TIAMAT · NAGA ABYSS',
      'CHRONOVYR · NAGA WAKTU',
      'AETHERION · NAGA BINTANG',
      'BAHAMUT · NAGA HAMPA',
    ];
    const bossName =
      floor <= 3
        ? campaignNames[floor - 1]
        : `${endlessNames[(floor - 4) % endlessNames.length]} (L.${floor})`;
    const mesh = buildDragonBossMesh(floor);
    mesh.position.set(0, 0, -6.5);
    this.entitiesGroup.add(mesh);

    const maxHp = Math.round(1450 * (1 + (floor - 1) * 0.72) * this.getTierHpMult());
    const stunRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.35, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, side: THREE.DoubleSide })
    );
    stunRing.rotation.x = -Math.PI / 2;
    stunRing.position.y = 4.2;
    stunRing.visible = false;
    mesh.add(stunRing);

    const bossShieldOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 18, 14),
      new THREE.MeshBasicMaterial({
        color: floor === 2 ? 0x38e2f6 : 0xc084fc,
        wireframe: true,
        transparent: true,
        opacity: 0.48,
      })
    );
    bossShieldOrb.position.y = 1.6;
    bossShieldOrb.visible = false;
    mesh.add(bossShieldOrb);

    this.enemies.push({
      id: this.nextEnemyId++,
      kind: 'dragon_boss',
      isBoss: true,
      bossPhase: 1,
      isAlly: false,
      name: bossName,
      x: 0,
      z: -6.5,
      kbVx: 0,
      kbVz: 0,
      radius: 1.92,
      hp: maxHp,
      maxHp,
      shieldHp: 0,
      speed: 3.05 + (floor - 1) * 0.16,
      atk: Math.round((30 + (floor - 1) * 11) * this.getTierAtkMult()),
      range: 10.5,
      flankSide: 1,
      attackCooldown: 1.15,
      specialTimer: 2.0,
      blinkCooldown: 99,
      chargeWindup: 0,
      chargeTimer: 0,
      chargeDirX: 0,
      chargeDirZ: 1,
      stealthTimer: 0,
      snipeWindup: 0,
      snipeAngle: 0,
      stunTimer: 0,
      burnTimer: 0,
      poisonTimer: 0,
      dotTick: 0,
      flashTimer: 0,
      allyLife: 9999,
      mesh,
      stunRing,
      shieldOrb: bossShieldOrb,
      nextSkillTimer: 2.0,
      telegraphState: {
        mode: 'none',
        pattern: 'breath',
        timer: 0,
        duration: 1.28,
        angle: 0,
        targets: [],
        meshes: [],
      },
    });
  }

  private getComboRank(): string {
    if (this.combo >= 45) return 'SSS';
    if (this.combo >= 30) return 'SS';
    if (this.combo >= 18) return 'S';
    if (this.combo >= 11) return 'A';
    if (this.combo >= 6) return 'B';
    if (this.combo >= 2) return 'C';
    return 'D';
  }

  private isFrenzy(): boolean {
    return this.combo >= (this.hasCard('berserk_heart') ? 12 : 18);
  }

  private getEffectiveAtk(): number {
    const v = VESSELS[this.vesselId];
    let mult = 1 + this.perm.atkLv * 0.1 + (this.runLevel - 1) * 0.08 + this.shopAtkBonus;
    if (this.hasInherited('treasure_hunger')) {
      mult += Math.min(1.2, Math.floor(this.gold / 40) * 0.03);
    }
    if (this.hasCard('dragon_slayer')) mult += 0.32;
    if (this.hasCard('greed_crown') && this.hp / this.maxHp >= 0.6) mult += 0.25;
    if (this.roomCurse === 'blood_frenzy') mult += 0.3;
    if (this.isFrenzy()) mult += 0.22;
    return v.stats.atk * mult;
  }

  private getEffectiveSpeed(): number {
    const v = VESSELS[this.vesselId];
    let mult = 1;
    if (this.blessingId === 'titan_gale') mult += 0.12;
    if (this.hasCard('phantom_boots')) mult += 0.18;
    if (this.isFrenzy()) mult += 0.12;
    return v.stats.speed * mult;
  }

  private getEffectiveCrit(): number {
    const v = VESSELS[this.vesselId];
    let crit = v.stats.crit + (this.runLevel - 1) * 0.015;
    if (this.hasInherited('scavenger_instinct')) crit += 0.15;
    if (this.hasCard('piercing_rune')) crit += 0.15;
    if (this.isFrenzy()) crit += 0.18;
    return Math.min(0.9, crit);
  }

  public triggerUltimate(): void {
    if (this.paused || this.ultCharge < 100) return;
    this.callbacks.onPlayerAction?.('ult');
    this.ultCharge = 0;
    sfx.playUltimate();
    this.shakeIntensity = 0.52;
    this.hitStopTimer = 0.045;
    this.swingAnim = 1;
    this.spawnShockwave(this.playerX, this.playerZ, 6.2, VESSELS[this.vesselId].tint);

    const atk = this.getEffectiveAtk();

    if (this.vesselId === 'slime') {
      this.showBanner('SEMBURAN ASAM KOROSIF!', 'perfect', 1.6);
      for (let i = -2; i <= 2; i++) {
        this.firePlayerProjectile(this.playerAngle + i * 0.26, atk * 2.0, 'acid', 4.0, 2, true);
      }
    } else if (this.vesselId === 'goblin') {
      this.showBanner('TUSUKAN BAYANGAN KRITIKAL!', 'perfect', 1.6);
      this.dashTimer = 0.26;
      this.invulnTimer = 0.5;
      this.dashDirX = Math.sin(this.playerAngle);
      this.dashDirZ = Math.cos(this.playerAngle);
      this.spawnSlashArc(this.playerX, this.playerZ, this.playerAngle, 4.4, 0x44ddff);
      [...this.enemies].forEach((e) => {
        if (!e.isAlly && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < 6.6) {
          this.damageEnemy(e, atk * 2.9, 'physical', true, this.dashDirX * 6, this.dashDirZ * 6);
        }
      });
    } else if (this.vesselId === 'skeleton') {
      this.showBanner('BADAI TOMBAK TULANG!', 'perfect', 1.6);
      for (let i = -3; i <= 3; i++) {
        this.firePlayerProjectile(this.playerAngle + i * 0.16, atk * 1.95, 'necro', 7.2, 4);
      }
    } else if (this.vesselId === 'mimic') {
      this.showBanner('GIGITAN SERGAPAN MIMIC!', 'perfect', 1.6);
      this.spawnBurstParticles(this.playerX, 0.9, this.playerZ, 0xffc836, 20);
      [...this.enemies].forEach((e) => {
        if (!e.isAlly && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < 5.8) {
          e.stunTimer = Math.max(e.stunTimer, 1.5);
          this.spawnLootBurst(e.x, e.z, 2, 0, 0, false, false, false, false);
          this.damageEnemy(e, atk * 3.5, 'physical', true, 0, -6.5);
        }
      });
    } else if (this.vesselId === 'hobgoblin') {
      this.showBanner('SERUDUKAN PERISAI BAJA · WALL SLAM!', 'perfect', 1.7);
      this.dashTimer = 0.28;
      this.invulnTimer = 0.6;
      this.dashDirX = Math.sin(this.playerAngle);
      this.dashDirZ = Math.cos(this.playerAngle);
      [...this.enemies].forEach((e) => {
        if (!e.isAlly && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < 6.4) {
          const dx = e.x - this.playerX;
          const dz = e.z - this.playerZ;
          const len = Math.max(0.1, Math.hypot(dx, dz));
          this.damageEnemy(e, atk * 2.4, 'physical', true, (dx / len) * 16.5, (dz / len) * 16.5);
        }
      });
    } else if (this.vesselId === 'pyromancer') {
      this.showBanner('GELOMBANG API NERAKA!', 'perfect', 1.7);
      this.spawnBurstParticles(this.playerX, 0.8, this.playerZ, 0xff5726, 28);
      this.triggerElementalPoolsNear(this.playerX, this.playerZ, 9.5, 'fire');
      [...this.enemies].forEach((e) => {
        if (!e.isAlly && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < 8.0) {
          e.burnTimer = 4.5;
          this.damageEnemy(e, atk * 2.75, 'fire', true, 0, 0);
        }
      });
    } else if (this.vesselId === 'dragonkin') {
      this.showBanner('NAPAS NAGA PETIR & API!', 'perfect', 1.9);
      this.spawnSlashArc(this.playerX, this.playerZ, this.playerAngle, 5.4, 0xffb82e);
      this.triggerElementalPoolsNear(this.playerX, this.playerZ, 12, 'fire');
      this.triggerElementalPoolsNear(this.playerX, this.playerZ, 12, 'lightning');
      for (let i = -3; i <= 3; i++) {
        this.firePlayerProjectile(
          this.playerAngle + i * 0.15,
          atk * 2.35,
          i % 2 === 0 ? 'fire' : 'lightning',
          7.5,
          4
        );
      }
    } else {
      this.showBanner('BANGKITKAN LEGIUN MATI!', 'perfect', 1.9);
      this.spawnBurstParticles(this.playerX, 1.0, this.playerZ, 0xc084fc, 24);
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        this.spawnEnemy(
          'ally_skeleton',
          THREE.MathUtils.clamp(this.playerX + Math.cos(ang) * 2.2, -9, 9),
          THREE.MathUtils.clamp(this.playerZ + Math.sin(ang) * 2.2, -10, 10),
          true
        );
      }
      [...this.enemies].forEach((e) => {
        if (!e.isAlly && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < 6.8) {
          this.damageEnemy(e, atk * 2.2, 'necro', true, 0, 0);
        }
      });
    }
  }

  /**
   * ELAK + PARRY DEFLECT BULLET-TIME!
   * Pressing Dash right near enemy bullets or lunges reflects bullets back in slow-motion!
   */
  public triggerDash(): void {
    if (this.paused || this.dashCooldown > 0) return;
    this.callbacks.onPlayerAction?.('dash');
    const cdBase = this.hasCard('phantom_boots') ? 1.25 : 1.9;
    this.dashCooldown = cdBase;
    this.dashTimer = 0.2;
    this.invulnTimer = Math.max(this.invulnTimer, 0.36);
    this.parryWindowTimer = 0.24;

    let dx = this.joyVecX;
    let dz = this.joyVecZ;
    if (Math.hypot(dx, dz) < 0.1) {
      dx = Math.sin(this.playerAngle);
      dz = Math.cos(this.playerAngle);
    }
    const len = Math.max(0.01, Math.hypot(dx, dz));
    this.dashDirX = dx / len;
    this.dashDirZ = dz / len;

    // Check immediate PARRY DEFLECT against nearby enemy projectiles or charging enemies!
    let deflectedAny = false;
    const atk = this.getEffectiveAtk();
    for (const p of this.projectiles) {
      if (!p.fromPlayer && Math.hypot(p.x - this.playerX, p.z - this.playerZ) <= 4.4) {
        p.fromPlayer = true;
        p.deflected = true;
        p.vx = -p.vx * 1.65;
        p.vz = -p.vz * 1.65;
        p.damage = Math.max(p.damage * 2.4, atk * 3.1);
        p.element = 'lightning';
        p.knockback = 8.5;
        p.pierce = 3;
        p.life = 1.4;
        const pMat = p.mesh.material as THREE.MeshStandardMaterial;
        pMat.color.setHex(0x63f5ff);
        pMat.emissive.setHex(0x38e2f6);
        deflectedAny = true;
      }
    }

    // Also trigger Perfect Dodge if dodging right next to a charging / lunging / attacking enemy!
    if (!deflectedAny) {
      for (const e of this.enemies) {
        if (
          !e.isAlly &&
          !e.dead &&
          Math.hypot(e.x - this.playerX, e.z - this.playerZ) <= e.radius + 2.5 &&
          (e.chargeTimer > 0 || e.chargeWindup > 0 || e.snipeWindup > 0 || e.attackCooldown < 0.22)
        ) {
          deflectedAny = true;
          break;
        }
      }
    }

    if (deflectedAny) {
      this.triggerPerfectDeflect();
    } else {
      this.spawnBurstParticles(this.playerX, 0.6, this.playerZ, 0x44ddff, 10);
      sfx.playAttack('lightning');
    }

    if (this.hasCard('phantom_boots') || this.activeSynergies.includes('DEWA KILAT HAMPA')) {
      const isEvo = this.activeSynergies.includes('DEWA KILAT HAMPA');
      this.spawnShockwave(this.playerX, this.playerZ, isEvo ? 5.2 : 3.6, '#44ddff');
      if (isEvo) this.ultCharge = Math.min(100, this.ultCharge + 18);
      [...this.enemies].forEach((e) => {
        if (!e.isAlly && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < (isEvo ? 5.0 : 3.5)) {
          this.damageEnemy(e, atk * (isEvo ? 1.8 : 1.15), 'lightning', isEvo, 0, 0);
        }
      });
    }
  }

  private triggerPerfectDeflect(): void {
    this.parryWindowTimer = 0;
    this.bulletTimeTimer = 0.44;
    this.hitStopTimer = 0.04;
    this.invulnTimer = Math.max(this.invulnTimer, 0.65);
    this.screenFlashAlpha = 0.36;
    this.screenFlashColor = '#44ddff';
    this.shakeIntensity = 0.38;
    this.ultCharge = Math.min(100, this.ultCharge + 32);
    this.combo += 4;
    this.comboTimer = 4.0;
    const hasRiposte = this.hasCard('parry_riposte');
    this.healPlayer(Math.round(this.maxHp * (hasRiposte ? 0.14 : 0.08)));
    sfx.playParryDeflect();
    this.spawnShockwave(this.playerX, this.playerZ, 5.4, '#63f5ff');
    this.showBanner('PARRY DEFLECT · ZIRAH MUSUH RETAK (+50% DMG)!', 'perfect', 1.5);

    // Visible World AI Reaction to Parry: Stagger & Armor-Break attackers + shatter Boss Phase Shield + panic ranged!
    let riposteBolts = hasRiposte ? 3 : 1;
    for (const e of [...this.enemies]) {
      if (e.isAlly || e.dead) continue;
      const dist = Math.hypot(e.x - this.playerX, e.z - this.playerZ);
      // Break Boss Runic/Storm Shield immediately on Parry Deflect!
      if (e.isBoss && e.shieldHp > 0) {
        e.shieldHp = 0;
        if (e.shieldOrb) e.shieldOrb.visible = false;
        e.armorBrokenTimer = 5.0;
        e.stunTimer = Math.max(e.stunTimer, 1.4);
        this.addFloatingText(e.x, 3.2, e.z, 'SEGEL BOS HANCUR!', '#63f5ff', 1.28);
      }
      if (dist <= 6.2) {
        const dx = e.x - this.playerX;
        const dz = e.z - this.playerZ;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        e.armorBrokenTimer = 4.5;
        if (!e.isBoss) {
          e.stunTimer = Math.max(e.stunTimer, 1.65);
          this.addFloatingText(e.x, 2.2, e.z, 'ZIRAH RETAK!', '#63f5ff', 1.05);
        }
        this.damageEnemy(e, this.getEffectiveAtk() * 1.9, 'lightning', true, (dx / len) * 12, (dz / len) * 12);
      } else if ((e.kind === 'bone_archer' || e.kind === 'cultist') && dist < 12) {
        // Ranged enemies visibly flinch and scatter back when witnessing a Parry!
        const awayX = e.x - this.playerX;
        const awayZ = e.z - this.playerZ;
        const al = Math.max(0.1, Math.hypot(awayX, awayZ));
        e.kbVx += (awayX / al) * 7.5;
        e.kbVz += (awayZ / al) * 7.5;
        e.attackCooldown = Math.max(e.attackCooldown, 0.9);
      }
      if (riposteBolts > 0 && dist < 14) {
        riposteBolts--;
        this.spawnLightningArc(this.playerX, this.playerZ, e.x, e.z);
        this.damageEnemy(e, this.getEffectiveAtk() * 1.45, 'lightning', true, 0, 0, true);
      }
    }
  }

  public useCrimsonPotion(): void {
    if (this.paused || this.potions <= 0 || this.hp >= this.maxHp) return;
    this.potions -= 1;
    let healAmt = Math.round(this.maxHp * 0.45);
    if (this.blessingId === 'immortal_chalice') healAmt = Math.round(healAmt * 1.2);
    this.healPlayer(healAmt);
    sfx.playLevelUp();
    this.spawnBurstParticles(this.playerX, 0.9, this.playerZ, 0xff4d6d, 16);
  }

  private healPlayer(amount: number): void {
    if (amount <= 0) return;
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const actual = Math.round(this.hp - prev);
    if (actual > 0) {
      this.addFloatingText(this.playerX, 1.9, this.playerZ, `+${actual} HP`, '#4ade80', 1.05);
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public enterPortalIfReady(): void {
    if (!this.portalOpen || this.roomTransitionLocked) return;
    this.roomTransitionLocked = true;
    this.paused = true;
    // Clear victory condition upon conquering Floor 3 Ancient Dragon King!
    // Add bonus directly to `this.score` & `this.shardsEarned` so score NEVER drops when continuing Endless!
    if (this.room === 3 && this.floor === 3 && !this.endlessMode) {
      this.score += 8000;
      this.shardsEarned += 25;
      this.pushHudSnapshot();
      this.callbacks.onCampaignVictory({
        floor: this.floor,
        room: this.room,
        level: this.runLevel,
        runTimeSec: Math.round(this.runElapsedSec),
        score: Math.round(this.score),
        kills: this.totalKills,
        gold: this.gold,
        shardsEarned: this.shardsEarned,
        vesselId: this.vesselId,
        inheritedSkillId: this.inheritedSkillId,
        acquiredCards: [...this.acquiredCards],
        cause: 'Menaklukkan Raja Naga Purba (Lantai 3)',
        victory: true,
      });
      return;
    }
    this.callbacks.onRoomCleared({
      floor: this.floor,
      room: this.room,
      wasBoss: this.room === 3,
    });
  }

  private showBanner(text: string, tone: 'info' | 'warn' | 'perfect', duration: number): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      if (this.screenFlashAlpha > 0) {
        this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - rawDt * 1.8);
      }

      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
      } else {
        let timeScale = 1;
        if (this.bulletTimeTimer > 0) {
          this.bulletTimeTimer = Math.max(0, this.bulletTimeTimer - rawDt);
          timeScale = 0.24;
        }
        const simDt = rawDt * timeScale;
        this.elapsedSim += simDt;
        this.update(simDt, this.elapsedSim);
      }
    }

    this.composer.render();
    this.renderInkOverlay();
  };

  private update(dt: number, elapsed: number): void {
    if (!this.playerMesh) return;
    this.runElapsedSec += dt;

    // Update live GLSL Shaders (Lava + Portal Vortex)
    for (const m of this.lavaShaderMats) m.uniforms.uTime.value = elapsed;
    if (this.portalShaderMat) {
      this.portalShaderMat.uniforms.uTime.value = elapsed;
      this.portalShaderMat.uniforms.uOpen.value = this.portalOpen ? 1.0 : 0.0;
    }

    // Drift ambient 3D embers upward
    if (this.ambientEmbers) {
      const pos = this.ambientEmbers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * 0.65;
        if (y > 7.0) y = 0.3;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.gemStreakTimer > 0) {
      this.gemStreakTimer -= dt;
      if (this.gemStreakTimer <= 0) this.gemStreak = 0;
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.parryWindowTimer > 0) this.parryWindowTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    // Subtle Slime passive regen (tuned down so combat remains deadly!)
    if (this.hasInherited('gelatinous_body') && this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 0.75 * dt);
    }

    // Room Curse Live Hazards (Meteor Rain / Wild Lightning Storm!)
    if (!this.portalOpen && (this.roomCurse === 'meteor_rain' || this.roomCurse === 'wild_storm')) {
      this.curseHazardTimer -= dt;
      if (this.curseHazardTimer <= 0) {
        this.curseHazardTimer = this.roomCurse === 'meteor_rain' ? 3.2 : 3.6;
        const tx = this.playerX + (Math.random() - 0.5) * 4.5;
        const tz = this.playerZ + (Math.random() - 0.5) * 4.5;
        this.spawnEnemyMortar(tx, tz, 26 + this.floor * 6, 2.35, this.roomCurse === 'wild_storm');
      }
    }

    // Meteor Crown mythic relic
    if (this.hasCard('meteor_crown')) {
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = 3.8;
        const target = this.findNearestEnemy(this.playerX, this.playerZ, 22);
        if (target) {
          this.callFriendlyMeteor(target.x, target.z);
        }
      }
    }

    // Orbiting Storm Orb relic
    if (this.hasCard('thunder_orb')) {
      this.thunderOrbTimer -= dt;
      if (this.thunderOrbTimer <= 0) {
        this.thunderOrbTimer = 2.4;
        const target = this.findNearestEnemy(this.playerX, this.playerZ, 12.5);
        if (target) {
          this.spawnLightningArc(this.playerX, this.playerZ, target.x, target.z);
          this.damageEnemy(target, this.getEffectiveAtk() * 1.15, 'lightning', false, 0, 0, true);
        }
      }
    }

    // Flicker braziers & volumetric halos
    for (const t of this.torches) {
      const f = 1 + Math.sin(elapsed * 10 + t.phase) * 0.16;
      t.light.intensity = 4.8 * f;
      t.flame.scale.setScalar(0.9 + Math.sin(elapsed * 13 + t.phase) * 0.16);
      t.halo.scale.setScalar(2.65 * f);
    }

    // Player Movement & Track Velocity for Smart Enemy Lead-Aiming!
    const prevPX = this.playerX;
    const prevPZ = this.playerZ;
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.pointerActive) {
      moveX += this.joyVecX;
      moveZ += this.joyVecZ;
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.playerX += this.dashDirX * 20.5 * dt;
      this.playerZ += this.dashDirZ * 20.5 * dt;
    } else if (Math.hypot(moveX, moveZ) > 0.04) {
      this.callbacks.onPlayerAction?.('move');
      const len = Math.max(1, Math.hypot(moveX, moveZ));
      const spd = this.getEffectiveSpeed();
      this.playerX += (moveX / len) * spd * dt;
      this.playerZ += (moveZ / len) * spd * dt;
    }

    const resolvedPlayer = this.resolveArenaAndPillars(this.playerX, this.playerZ, 0.65);
    this.playerX = resolvedPlayer.x;
    this.playerZ = resolvedPlayer.z;
    this.playerVx = (this.playerX - prevPX) / Math.max(0.001, dt);
    this.playerVz = (this.playerZ - prevPZ) / Math.max(0.001, dt);

    // Mana Crystals shatter
    for (const c of this.crystals) {
      if (!c.alive) continue;
      c.mesh.rotation.y += dt * 1.6;
      c.mesh.position.y = Math.sin(elapsed * 3.5 + c.x) * 0.08;
      if (Math.hypot(this.playerX - c.x, this.playerZ - c.z) < 1.38) {
        this.shatterManaCrystal(c);
      }
    }

    // Check Portal Entry
    if (this.portalOpen && !this.roomTransitionLocked) {
      this.portalRing.rotation.z += dt * 2.4;
      if (Math.abs(this.playerX) < 2.6 && this.playerZ < -ARENA_HALF_Z + 2.4) {
        this.enterPortalIfReady();
        return;
      }
    }

    // Update Ambush Summon Portals
    for (let i = this.summonPortals.length - 1; i >= 0; i--) {
      const sp = this.summonPortals[i];
      sp.timer -= dt;
      sp.mesh.rotation.z += dt * 4.5;
      const sc = 0.4 + Math.min(1, 1 - sp.timer) * 0.8;
      sp.mesh.scale.setScalar(sc);
      if (sp.timer <= 0) {
        this.fxGroup.remove(sp.mesh);
        this.summonPortals.splice(i, 1);
        this.spawnBurstParticles(sp.x, 0.8, sp.z, 0xc084fc, 10);
        this.spawnEnemy(sp.kind, sp.x, sp.z, false, sp.isElite);
      }
    }

    // Safety Watchdog: finalize 0-HP units & trigger next wave / portal cleanly!
    for (const u of [...this.enemies]) {
      if (!u.dead && u.hp <= 0) this.handleEnemyDeath(u);
    }
    const livingNonAlly = this.enemies.filter((u) => !u.isAlly && !u.dead).length;
    if (!this.portalOpen && livingNonAlly === 0 && this.summonPortals.length === 0) {
      if (this.wavePending > 0) {
        const toSpawn = this.wavePending;
        this.wavePending = 0;
        this.spawnWaveBatch(toSpawn, true);
        this.showBanner('PORTAL PENYERGAPAN TERBUKA · GELOMBANG KEDUA!', 'warn', 2.2);
      } else {
        this.openExitPortal();
      }
    }

    // Priority Target Focus (Tap enemy / Tab / R / FOKUS button) with auto-nearest fallback!
    const v = VESSELS[this.vesselId];
    let focusedUnit: EnemyUnit | null = null;
    if (this.focusedEnemyId !== null) {
      focusedUnit =
        this.enemies.find((u) => u.id === this.focusedEnemyId && !u.isAlly && !u.dead && u.hp > 0) || null;
      if (!focusedUnit) this.focusedEnemyId = null;
    }
    const maxFocusReach = v.stats.range + 4.5;
    const nearest =
      focusedUnit && Math.hypot(focusedUnit.x - this.playerX, focusedUnit.z - this.playerZ) <= maxFocusReach
        ? focusedUnit
        : this.findNearestEnemy(this.playerX, this.playerZ, v.stats.range + 1.5);
    const reticleTarget = focusedUnit || nearest;
    if (reticleTarget) {
      if (nearest) {
        this.playerAngle = Math.atan2(nearest.x - this.playerX, nearest.z - this.playerZ);
      } else if (Math.hypot(moveX, moveZ) > 0.1) {
        this.playerAngle = Math.atan2(moveX, moveZ);
      }
      this.targetReticle.visible = true;
      this.targetReticle.position.set(reticleTarget.x, 0.055, reticleTarget.z);
      (this.targetReticle.material as THREE.MeshBasicMaterial).color.setHex(
        focusedUnit ? 0xff3b5c : 0xffcf38
      );
      const rs = (reticleTarget.isBoss ? 2.15 : 1.08) + Math.sin(elapsed * 10) * 0.1;
      this.targetReticle.scale.set(rs, rs, 1);
    } else {
      this.targetReticle.visible = false;
      if (Math.hypot(moveX, moveZ) > 0.1) this.playerAngle = Math.atan2(moveX, moveZ);
    }

    // Auto-attack (faster during S/SS/SSS Frenzy Overdrive!)
    this.attackTimer -= dt;
    const rateMult = (this.hasCard('crimson_fang') ? 1.18 : 1) * (this.isFrenzy() ? 1.32 : 1);
    if (nearest && this.attackTimer <= 0) {
      this.attackTimer = 1 / (v.stats.fireRate * rateMult);
      this.performBasicAttack();
    }

    // Animate Player Rig & Frenzy Aura
    this.playerMesh.position.set(this.playerX, 0, this.playerZ);
    this.playerMesh.rotation.y = this.playerAngle;
    this.playerRing.position.set(this.playerX, 0.04, this.playerZ);
    this.frenzyAura.position.set(this.playerX, 0.045, this.playerZ);
    this.frenzyAura.rotation.z += dt * 3.5;
    (this.frenzyAura.material as THREE.MeshBasicMaterial).opacity = this.isFrenzy()
      ? 0.55 + Math.sin(elapsed * 12) * 0.2
      : 0;

    const moving = Math.hypot(moveX, moveZ) > 0.08 || this.dashTimer > 0;
    if (this.swingAnim > 0) this.swingAnim = Math.max(0, this.swingAnim - dt * 5.6);
    animateRigLimbs(this.playerMesh, elapsed, moving, this.swingAnim, false);

    // Update World Systems
    this.updateElementalPools(dt, elapsed);
    this.updateTrapsTurretsAndMortars(dt, elapsed);
    this.updateProjectiles(dt);
    this.updateEnemies(dt, elapsed);
    this.updateLootOrbs(dt, elapsed);
    this.updateCombatVfx(dt);

    // Smooth Three-Quarter Heroic Follow Camera (+18% tactical zoom-out during Boss & Mini-Boss fights!)
    const aspect = this.worldCanvas.width / Math.max(1, this.worldCanvas.height);
    const isPortrait = aspect < 0.88;
    const hasActiveBoss = this.enemies.some((u) => u.isBoss && !u.dead && u.hp > 0);
    const bossZoom = hasActiveBoss ? 1.18 : 1.0;
    const camHeight = (isPortrait ? 16.4 : 13.6) * bossZoom;
    const camZDist = (isPortrait ? 14.4 : 12.2) * bossZoom;

    let shakeX = 0;
    let shakeZ = 0;
    if (this.shakeIntensity > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeZ = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.5);
    }

    const targetCamX = this.playerX * (isPortrait ? 0.36 : 0.46) + shakeX;
    const targetCamZ = this.playerZ * 0.78 + camZDist + shakeZ;
    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 7.5);
    this.camera.position.y += (camHeight - this.camera.position.y) * Math.min(1, dt * 7.5);
    this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 7.5);
    this.camera.lookAt(this.playerX * 0.42, 0.9, this.playerZ * 0.72 - 1.55);

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.08;
      this.pushHudSnapshot();
    }
  }

  private performBasicAttack(): void {
    const v = VESSELS[this.vesselId];
    this.swingAnim = 1;
    this.attackCount += 1;

    let elem: ElementType = v.attackElement;
    if (this.blessingId === 'storm_conduit' && this.attackCount % 2 === 0) elem = 'lightning';
    else if ((this.blessingId === 'primordial_flame' || this.hasCard('oil_igniter')) && elem === 'physical') {
      elem = 'fire';
    }

    let kb = v.stats.knockback;
    if (this.blessingId === 'titan_gale') kb *= 1.65;
    if (this.hasCard('wall_breaker')) kb *= 1.75;

    let pierce = this.vesselId === 'skeleton' || this.vesselId === 'dragonkin' ? 2 : 1;
    if (this.hasCard('piercing_rune')) pierce += 1;

    const atk = this.getEffectiveAtk();
    sfx.playAttack(elem);

    // Sweeping 3D Crescent Weapon Slash Arc VFX!
    const slashColor =
      elem === 'fire' ? 0xff7b29 : elem === 'lightning' ? 0x44ddff : elem === 'acid' ? 0x36f28f : elem === 'necro' ? 0xc084fc : 0xffe066;
    this.spawnSlashArc(
      this.playerX + Math.sin(this.playerAngle) * 1.15,
      this.playerZ + Math.cos(this.playerAngle) * 1.15,
      this.playerAngle,
      this.vesselId === 'dragonkin' ? 3.2 : 2.2,
      slashColor
    );

    const shots = this.hasCard('twin_fang') ? 2 : 1;
    for (let s = 0; s < shots; s++) {
      const spread = shots === 2 ? (s === 0 ? -0.11 : 0.11) : 0;
      this.firePlayerProjectile(this.playerAngle + spread, atk, elem, kb, pierce);
    }

    // Frenzy Overdrive or Dragon Scale bonus echo!
    if ((this.isFrenzy() && this.attackCount % 3 === 0) || (this.hasInherited('dragon_scale') && this.attackCount % 4 === 0)) {
      this.firePlayerProjectile(this.playerAngle, atk * 1.35, 'fire', kb * 1.25, 2);
    }
  }

  private firePlayerProjectile(
    angle: number,
    damage: number,
    element: ElementType,
    knockback: number,
    pierce: number,
    leavesAcidPool = false
  ): void {
    const colorMap: Record<ElementType, number> = {
      physical: 0xffe066,
      acid: 0x36f28f,
      fire: 0xff6224,
      lightning: 0x44ddff,
      necro: 0xc084fc,
    };
    const col = colorMap[element];
    const isWave = this.vesselId === 'dragonkin' || this.vesselId === 'hobgoblin';
    const geo = isWave
      ? new THREE.BoxGeometry(1.25, 0.14, 0.56)
      : new THREE.ConeGeometry(0.19, 0.92, 6);
    if (!isWave) geo.rotateX(Math.PI / 2);

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 2.4,
        roughness: 0.12,
      })
    );
    const sx = this.playerX + Math.sin(angle) * 0.85;
    const sz = this.playerZ + Math.cos(angle) * 0.85;
    mesh.position.set(sx, 0.96, sz);
    mesh.rotation.y = angle;
    this.fxGroup.add(mesh);

    const speed = 19.5;
    this.projectiles.push({
      fromPlayer: true,
      x: sx,
      y: 0.96,
      z: sz,
      vx: Math.sin(angle) * speed,
      vz: Math.cos(angle) * speed,
      radius: 0.44,
      damage,
      element,
      knockback,
      pierce,
      hitIds: new Set<number>(),
      life: 0.95,
      leavesAcidPool,
      mesh,
    });
  }

  private fireEnemyProjectile(
    x: number,
    z: number,
    angle: number,
    damage: number,
    color: number,
    speedOverride?: number,
    splitting = false
  ): void {
    const slowMult = this.hasCard('dragon_slayer') ? 0.8 : 1;
    const floorSpdMult = this.floor === 1 ? 0.72 : this.floor === 2 ? 0.88 : 1.0;
    const speed = (speedOverride ?? 13.8) * slowMult * floorSpdMult;
    const geo = splitting
      ? new THREE.DodecahedronGeometry(0.36, 0)
      : new THREE.OctahedronGeometry(0.25, 0);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.35,
        roughness: 0.16,
      })
    );
    if (!splitting) mesh.scale.set(0.85, 0.85, 1.65);
    mesh.rotation.y = angle;
    mesh.position.set(x, 1.0, z);
    this.fxGroup.add(mesh);

    this.projectiles.push({
      fromPlayer: false,
      splitting,
      x,
      y: 1.0,
      z,
      vx: Math.sin(angle) * speed,
      vz: Math.cos(angle) * speed,
      radius: splitting ? 0.42 : 0.34,
      damage,
      element: 'fire',
      knockback: 0,
      pierce: 1,
      hitIds: new Set<number>(),
      life: 2.5,
      mesh,
    });
  }

  /**
   * Smart Predictive Lead-Aiming: calculates where the moving player will be!
   */
  private predictAimAngle(fromX: number, fromZ: number, projSpeed: number): number {
    const dist = Math.hypot(this.playerX - fromX, this.playerZ - fromZ);
    const tFlight = Math.min(0.65, dist / Math.max(4, projSpeed)) * 0.72;
    const predX = THREE.MathUtils.clamp(this.playerX + this.playerVx * tFlight, -ARENA_HALF_X + 1, ARENA_HALF_X - 1);
    const predZ = THREE.MathUtils.clamp(this.playerZ + this.playerVz * tFlight, -ARENA_HALF_Z + 1, ARENA_HALF_Z - 1);
    return Math.atan2(predX - fromX, predZ - fromZ);
  }

  /**
   * 5-Ray Obstacle Steering so enemies intelligently navigate around walls, pillars & lava chasms!
   */
  private computeSteeredDir(
    ex: number,
    ez: number,
    targetX: number,
    targetZ: number,
    radius: number
  ): { x: number; z: number } {
    const baseAngle = Math.atan2(targetX - ex, targetZ - ez);
    const offsets = [0, 0.55, -0.55, 1.15, -1.15];
    for (const off of offsets) {
      const ang = baseAngle + off;
      const dx = Math.sin(ang);
      const dz = Math.cos(ang);
      const probeX = ex + dx * 1.45;
      const probeZ = ez + dz * 1.45;
      if (!this.isPointBlocked(probeX, probeZ, radius * 0.9)) {
        return { x: dx, z: dz };
      }
    }
    return { x: Math.sin(baseAngle), z: Math.cos(baseAngle) };
  }

  private isPointBlocked(x: number, z: number, radius: number): boolean {
    if (Math.abs(x) > ARENA_HALF_X - radius || Math.abs(z) > ARENA_HALF_Z - radius) return true;
    for (const pil of this.pillars) {
      if (Math.hypot(x - pil.x, z - pil.z) < pil.radius + radius) return true;
    }
    for (const bw of this.boxWalls) {
      if (Math.abs(x - bw.x) < bw.halfW + radius && Math.abs(z - bw.z) < bw.halfD + radius) return true;
    }
    return false;
  }

  private spawnEnemyMortar(
    tx: number,
    tz: number,
    damage: number,
    radius = 2.25,
    isWildStorm = false
  ): void {
    const cx = THREE.MathUtils.clamp(tx, -ARENA_HALF_X + 1.5, ARENA_HALF_X - 1.5);
    const cz = THREE.MathUtils.clamp(tz, -ARENA_HALF_Z + 1.5, ARENA_HALF_Z - 1.5);
    const fillMesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24),
      new THREE.MeshBasicMaterial({
        color: isWildStorm ? 0x38e2f6 : 0xd946ef,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.26,
      })
    );
    fillMesh.rotation.x = -Math.PI / 2;
    fillMesh.position.set(cx, 0.055, cz);

    const rimMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.14, radius, 24),
      new THREE.MeshBasicMaterial({
        color: isWildStorm ? 0x72f5ff : 0xff4d6d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    rimMesh.rotation.x = -Math.PI / 2;
    rimMesh.position.set(cx, 0.06, cz);

    this.fxGroup.add(fillMesh, rimMesh);
    this.mortars.push({
      x: cx,
      z: cz,
      radius,
      timer: 0,
      duration: 1.0,
      damage,
      isWildStorm,
      fillMesh,
      rimMesh,
    });
  }

  private callFriendlyMeteor(tx: number, tz: number): void {
    this.spawnBurstParticles(tx, 1.0, tz, 0xff5726, 20);
    this.spawnShockwave(tx, tz, 3.4, '#ff7b29');
    this.addScorchDecal(tx, tz, 2.4);
    this.triggerElementalPoolsNear(tx, tz, 2.8, 'fire');
    for (const e of [...this.enemies]) {
      if (!e.isAlly && !e.dead && Math.hypot(e.x - tx, e.z - tz) < 3.2) {
        this.damageEnemy(e, this.getEffectiveAtk() * 1.95, 'fire', true, 0, 0, true);
      }
    }
    this.addFloatingText(tx, 2.5, tz, 'METEOR!', '#ff9f1c', 1.15);
  }

  private detonateBarrel(b: ExplosiveBarrel): void {
    if (!b.alive) return;
    b.alive = false;
    b.mesh.visible = false;
    sfx.playWallSlam();
    this.shakeIntensity = 0.52;
    this.hitStopTimer = 0.04;
    this.spawnBurstParticles(b.x, 0.9, b.z, 0xff541e, 28);
    this.spawnShockwave(b.x, b.z, 4.4, '#ff6b2b');
    this.addScorchDecal(b.x, b.z, 3.2);
    this.addFloatingText(b.x, 2.2, b.z, 'TONG MELEDAK!', '#ff9f1c', 1.35);
    this.triggerElementalPoolsNear(b.x, b.z, 3.8, 'fire');

    const blastDmg = 155 + this.floor * 42;
    for (const e of [...this.enemies]) {
      if (e.isAlly || e.dead || e.hp <= 0) continue;
      const dist = Math.hypot(e.x - b.x, e.z - b.z);
      if (dist <= 4.1 + e.radius) {
        const dx = (e.x - b.x) / Math.max(0.1, dist);
        const dz = (e.z - b.z) / Math.max(0.1, dist);
        e.burnTimer = Math.max(e.burnTimer, 3.5);
        this.damageEnemy(e, blastDmg, 'fire', true, dx * 13.5, dz * 13.5, true);
      }
    }

    if (Math.hypot(this.playerX - b.x, this.playerZ - b.z) <= 2.6) {
      this.damagePlayer(28, 'Ledakan Tong Mesiu', false);
    }

    for (const other of this.barrels) {
      if (other.alive && Math.hypot(other.x - b.x, other.z - b.z) <= 3.8) {
        this.detonateBarrel(other);
      }
    }
  }

  private updateTrapsTurretsAndMortars(dt: number, elapsed: number): void {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      b.mesh.scale.y = 1 + Math.sin(elapsed * 10 + b.x) * 0.025;
    }

    const cycleLen = 3.2;
    for (const st of this.spikeTraps) {
      st.hitCooldown = Math.max(0, st.hitCooldown - dt);
      const t = (elapsed + st.phase) % cycleLen;
      const warnMat = st.warnRim.material as THREE.MeshBasicMaterial;
      if (t < 1.65) {
        st.active = false;
        st.spikesGroup.position.y += (-0.48 - st.spikesGroup.position.y) * Math.min(1, dt * 12);
        warnMat.opacity = 0.16;
        warnMat.color.setHex(0x64748b);
      } else if (t < 2.3) {
        st.active = false;
        st.spikesGroup.position.y += (-0.18 - st.spikesGroup.position.y) * Math.min(1, dt * 10);
        warnMat.opacity = 0.55 + Math.sin(elapsed * 24) * 0.25;
        warnMat.color.setHex(0xff922b);
      } else {
        st.active = true;
        st.spikesGroup.position.y += (0.04 - st.spikesGroup.position.y) * Math.min(1, dt * 24);
        warnMat.opacity = 0.92;
        warnMat.color.setHex(0xff2a4b);

        if (st.hitCooldown <= 0) {
          let triggered = false;
          if (Math.abs(this.playerX - st.x) < 1.04 && Math.abs(this.playerZ - st.z) < 1.04) {
            this.damagePlayer(28 + this.floor * 6, 'Tertusuk Jebakan Duri Besi', true);
            triggered = true;
          }
          for (const e of [...this.enemies]) {
            if (!e.isAlly && !e.isBoss && !e.dead && e.hp > 0) {
              if (Math.abs(e.x - st.x) < 1.15 && Math.abs(e.z - st.z) < 1.15) {
                this.damageEnemy(e, 56 + this.floor * 16, 'physical', false, 0, 0, true);
                triggered = true;
              }
            }
          }
          if (triggered) st.hitCooldown = 0.5;
        }
      }
    }

    if (!this.portalOpen) {
      for (const ft of this.flameTurrets) {
        ft.angle += dt * 0.95;
        ft.headMesh.rotation.y = ft.angle;
        ft.fireTimer -= dt;
        if (ft.fireTimer <= 0) {
          ft.fireTimer = 1.65;
          const bolts = 4;
          for (let k = 0; k < bolts; k++) {
            const a = ft.angle + (k * Math.PI * 2) / bolts;
            this.fireEnemyProjectile(
              ft.x + Math.sin(a) * 0.85,
              ft.z + Math.cos(a) * 0.85,
              a,
              24 + this.floor * 6,
              0xff7b29,
              11.2
            );
          }
        }
      }
    }

    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const m = this.mortars[i];
      m.timer += dt;
      const pct = Math.min(1, m.timer / m.duration);
      (m.fillMesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + pct * 0.48;
      m.fillMesh.scale.setScalar(0.32 + pct * 0.68);

      if (m.timer >= m.duration) {
        const col = m.isWildStorm ? 0x44ddff : 0xd946ef;
        this.spawnBurstParticles(m.x, 0.7, m.z, col, 16);
        this.spawnShockwave(m.x, m.z, m.radius, m.isWildStorm ? '#44ddff' : '#e879f9');
        this.addScorchDecal(m.x, m.z, m.radius * 0.85);
        if (m.isWildStorm) {
          this.triggerElementalPoolsNear(m.x, m.z, m.radius, 'lightning');
        }
        if (Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.radius) {
          if (this.parryWindowTimer > 0) {
            this.triggerPerfectDeflect();
          } else {
            this.damagePlayer(
              m.damage,
              m.isWildStorm ? 'Sambaran Badai Petir Liar' : 'Ledakan Mortar Kultis Naga',
              false
            );
          }
        }
        this.fxGroup.remove(m.fillMesh);
        this.fxGroup.remove(m.rimMesh);
        this.mortars.splice(i, 1);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      if (p.fromPlayer && (p.element === 'fire' || p.element === 'lightning')) {
        this.triggerElementalPoolsNear(p.x, p.z, 0.65, p.element);
      }

      let blocked = false;
      if (p.fromPlayer) {
        for (const c of this.crystals) {
          if (c.alive && Math.hypot(p.x - c.x, p.z - c.z) < 0.95) this.shatterManaCrystal(c);
        }
        for (const b of this.barrels) {
          if (b.alive && Math.hypot(p.x - b.x, p.z - b.z) < 0.94) {
            this.detonateBarrel(b);
            blocked = true;
            break;
          }
        }
      }

      if (!blocked) {
        blocked =
          Math.abs(p.x) > ARENA_HALF_X + 0.3 || Math.abs(p.z) > ARENA_HALF_Z + 0.3 || p.life <= 0;
      }
      if (!blocked) {
        for (const pil of this.pillars) {
          if (Math.hypot(p.x - pil.x, p.z - pil.z) < pil.radius * 0.85) {
            blocked = true;
            this.spawnBurstParticles(p.x, 0.9, p.z, 0x94a3b8, 4);
            break;
          }
        }
      }
      if (!blocked) {
        for (const bw of this.boxWalls) {
          if (
            !bw.isChasm &&
            Math.abs(p.x - bw.x) < bw.halfW + 0.2 &&
            Math.abs(p.z - bw.z) < bw.halfD + 0.2
          ) {
            blocked = true;
            this.spawnBurstParticles(p.x, 0.9, p.z, 0x94a3b8, 4);
            break;
          }
        }
      }

      if (!blocked && p.fromPlayer) {
        for (const e of [...this.enemies]) {
          if (e.isAlly || e.dead || e.hp <= 0 || p.hitIds.has(e.id)) continue;
          if (Math.hypot(p.x - e.x, p.z - e.z) < e.radius + p.radius) {
            p.hitIds.add(e.id);
            const isCrit = p.deflected || Math.random() < this.getEffectiveCrit();
            const critMult = isCrit ? (this.hasCard('piercing_rune') ? 2.15 : 1.75) : 1;
            const len = Math.max(0.1, Math.hypot(p.vx, p.vz));
            this.damageEnemy(
              e,
              p.damage * critMult,
              p.element,
              isCrit,
              (p.vx / len) * p.knockback,
              (p.vz / len) * p.knockback
            );
            if (this.activeSynergies.includes('GUNCANGAN GRAVITASI')) {
              this.spawnShockwave(e.x, e.z, 2.8, '#ffbe2e');
            }
            if (isCrit && this.activeSynergies.includes('PEMBURU DARAH ABADI')) {
              this.healPlayer(4);
            }
            if (p.leavesAcidPool) e.poisonTimer = 5.0;
            p.pierce -= 1;
            if (p.pierce <= 0) {
              blocked = true;
              break;
            }
          }
        }
      } else if (!blocked && !p.fromPlayer) {
        const dPlayer = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
        if (dPlayer < 0.78) {
          if (this.parryWindowTimer > 0) {
            // Deflect right back at enemy!
            p.fromPlayer = true;
            p.deflected = true;
            p.vx = -p.vx * 1.65;
            p.vz = -p.vz * 1.65;
            p.damage = Math.max(p.damage * 2.5, this.getEffectiveAtk() * 3.2);
            p.element = 'lightning';
            p.pierce = 3;
            p.life = 1.4;
            this.triggerPerfectDeflect();
          } else {
            this.damagePlayer(p.damage, 'Dihantam Proyektil Musuh', false);
            blocked = true;
          }
        }
      }

      if (blocked) {
        // Magma Golem Splitting Boulder shatters into 4 molten cross-shards on impact!
        if (!p.fromPlayer && p.splitting) {
          for (let k = 0; k < 4; k++) {
            this.fireEnemyProjectile(
              p.x,
              p.z,
              (k * Math.PI) / 2 + Math.PI / 4,
              Math.round(p.damage * 0.65),
              0xff7b29,
              11.5,
              false
            );
          }
        }
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private triggerElementalPoolsNear(
    x: number,
    z: number,
    reach: number,
    element: 'fire' | 'lightning'
  ): void {
    for (const pool of this.pools) {
      if (Math.hypot(x - pool.x, z - pool.z) <= pool.radius + reach) {
        if (pool.kind === 'oil' && element === 'fire' && pool.ignitedTimer <= 0.2) {
          pool.ignitedTimer = 5.5;
          const pMat = pool.mesh.material as THREE.MeshStandardMaterial;
          pMat.map = pool.activeTex;
          pMat.emissive.setHex(0xff541e);
          pMat.emissiveIntensity = 1.45;
          pMat.needsUpdate = true;
          this.addFloatingText(pool.x, 1.3, pool.z, 'MINYAK TERBAKAR!', '#ff7b29', 1.18);
          this.spawnBurstParticles(pool.x, 0.5, pool.z, 0xff6224, 14);
        } else if (pool.kind === 'water' && element === 'lightning' && pool.electrifiedTimer <= 0.2) {
          pool.electrifiedTimer = 2.4;
          const pMat = pool.mesh.material as THREE.MeshStandardMaterial;
          pMat.map = pool.activeTex;
          pMat.emissive.setHex(0x38e2f6);
          pMat.emissiveIntensity = 1.45;
          pMat.needsUpdate = true;
          this.addFloatingText(pool.x, 1.3, pool.z, 'AIR TERSETRUM · STUN!', '#44ddff', 1.18);
          this.spawnBurstParticles(pool.x, 0.5, pool.z, 0x44ddff, 14);
          for (const e of [...this.enemies]) {
            if (!e.isAlly && !e.dead && e.hp > 0 && Math.hypot(e.x - pool.x, e.z - pool.z) <= pool.radius + 0.55) {
              if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, 1.45);
              this.spawnLightningArc(pool.x, pool.z, e.x, e.z);
              this.damageEnemy(e, this.getEffectiveAtk() * 0.9, 'lightning', false, 0, 0, true);
            }
          }
        }
      }
    }
  }

  private updateElementalPools(dt: number, elapsed: number): void {
    for (const pool of this.pools) {
      if (pool.ignitedTimer > 0) {
        pool.ignitedTimer -= dt;
        pool.tickTimer -= dt;
        if (Math.random() < 0.35) {
          this.spawnBurstParticles(
            pool.x + (Math.random() - 0.5) * pool.radius * 1.3,
            0.25,
            pool.z + (Math.random() - 0.5) * pool.radius * 1.3,
            0xff6a1a,
            1
          );
        }
        if (pool.tickTimer <= 0) {
          pool.tickTimer = 0.45;
          for (const e of [...this.enemies]) {
            if (!e.isAlly && !e.dead && e.hp > 0 && Math.hypot(e.x - pool.x, e.z - pool.z) <= pool.radius + 0.4) {
              e.burnTimer = 2.0;
              this.damageEnemy(e, this.getEffectiveAtk() * 0.55, 'fire', false, 0, 0, true);
            }
          }
          if (
            !this.hasInherited('gelatinous_body') &&
            !this.hasInherited('dragon_scale') &&
            Math.hypot(this.playerX - pool.x, this.playerZ - pool.z) <= pool.radius
          ) {
            this.damagePlayer(10, 'Terbakar Lautan Minyak', true);
          }
        }
        if (pool.ignitedTimer <= 0) {
          const pMat = pool.mesh.material as THREE.MeshStandardMaterial;
          pMat.map = pool.normalTex;
          pMat.emissive.setHex(0x000000);
          pMat.needsUpdate = true;
        }
      }

      if (pool.electrifiedTimer > 0) {
        pool.electrifiedTimer -= dt;
        pool.mesh.scale.setScalar(1 + Math.sin(elapsed * 22) * 0.03);
        if (pool.electrifiedTimer <= 0) {
          pool.mesh.scale.setScalar(1);
          const pMat = pool.mesh.material as THREE.MeshStandardMaterial;
          pMat.map = pool.normalTex;
          pMat.emissive.setHex(0x000000);
          pMat.needsUpdate = true;
        }
      }
    }
  }

  private shatterManaCrystal(c: ManaCrystal): void {
    c.alive = false;
    c.mesh.visible = false;
    const chargeGain = this.hasCard('mana_harvester') ? 45 : 32;
    this.ultCharge = Math.min(100, this.ultCharge + chargeGain);
    this.healPlayer(14);
    sfx.playCoin();
    this.spawnBurstParticles(c.x, 0.9, c.z, 0x52f2ff, 18);
    this.spawnShockwave(c.x, c.z, 2.5, '#52f2ff');
    this.addFloatingText(c.x, 1.8, c.z, `MANA +${chargeGain}%!`, '#52f2ff', 1.15);
  }

  private damageEnemy(
    e: EnemyUnit,
    rawDmg: number,
    element: ElementType,
    isCrit: boolean,
    kbX: number,
    kbZ: number,
    fromHazard = false
  ): void {
    if (e.dead || e.hp <= 0) return;

    let dmg = rawDmg;
    if (e.isBoss && this.blessingId === 'primordial_flame') dmg *= 1.22;
    if ((e.armorBrokenTimer ?? 0) > 0) dmg *= 1.5;
    if (this.focusedEnemyId === e.id) {
      dmg *= this.hasCard('hunter_mark') ? 1.32 : 1.15;
    }
    if (this.hasCard('glacial_core')) {
      if ((e.slowTimer ?? 0) > 0 || e.stunTimer > 0) dmg *= 1.18;
      e.slowTimer = Math.max(e.slowTimer ?? 0, 2.6);
    }

    // Cultist Arcane Shield absorbs hits first!
    if (e.shieldHp > 0) {
      const abs = Math.min(e.shieldHp, dmg);
      e.shieldHp -= abs;
      dmg -= abs;
      if (e.shieldOrb) e.shieldOrb.visible = e.shieldHp > 0;
    }

    e.hp = Math.max(0, e.hp - dmg);
    e.flashTimer = 0.11;

    if (!e.isBoss) {
      e.kbVx += kbX;
      e.kbVz += kbZ;
    } else {
      e.kbVx += kbX * 0.14;
      e.kbVz += kbZ * 0.14;
    }

    if (element === 'fire' && (this.hasCard('oil_igniter') || this.vesselId === 'pyromancer')) {
      e.burnTimer = Math.max(e.burnTimer, 3.0);
    }
    if (element === 'acid') e.poisonTimer = Math.max(e.poisonTimer, 3.5);

    const rounded = Math.max(1, Math.round(rawDmg));
    this.addFloatingText(
      e.x + (Math.random() - 0.5) * 0.5,
      e.isBoss ? 3.5 : 2.0,
      e.z,
      isCrit ? `CRIT ${rounded}!` : `${rounded}`,
      isCrit ? '#ffd43b' : element === 'acid' ? '#4ade80' : element === 'lightning' ? '#44ddff' : '#ffffff',
      isCrit ? 1.26 : 0.96
    );

    if (!fromHazard) {
      this.combo += 1;
      this.comboTimer = 3.5;
      sfx.playHit(isCrit);
      if (isCrit && rounded > 55) this.hitStopTimer = Math.max(this.hitStopTimer, 0.022);
      const ultGain = (this.hasCard('mana_harvester') ? 5.6 : 4.0) * (isCrit ? 1.3 : 1);
      this.ultCharge = Math.min(100, this.ultCharge + ultGain);
    }

    if (e.hp <= 0) this.handleEnemyDeath(e);

    // Jagged 3D Chain-Lightning & Duo Synergy Meteor Proc!
    if (!fromHazard && (element === 'lightning' || this.hasCard('chain_arc') || this.blessingId === 'storm_conduit')) {
      this.triggerElementalPoolsNear(e.x, e.z, 1.4, 'lightning');
      if (this.hasCard('chain_arc') || element === 'lightning') {
        let jumps = this.hasCard('chain_arc') ? 2 : 1;
        for (const other of [...this.enemies]) {
          if (
            jumps > 0 &&
            other.id !== e.id &&
            !other.isAlly &&
            !other.dead &&
            other.hp > 0 &&
            Math.hypot(other.x - e.x, other.z - e.z) < 4.8
          ) {
            jumps--;
            this.spawnLightningArc(e.x, e.z, other.x, other.z);
            this.spawnBurstParticles(other.x, 1.1, other.z, 0x44ddff, 5);
            this.damageEnemy(other, rawDmg * 0.45, 'lightning', false, 0, 0, true);
            if (this.activeSynergies.includes('BADAI PETIR MAGMA')) {
              this.callFriendlyMeteor(other.x, other.z);
            }
          }
        }
      }
    }
    if (!fromHazard && element === 'fire') {
      this.triggerElementalPoolsNear(e.x, e.z, 1.4, 'fire');
    }
  }

  private handleEnemyDeath(e: EnemyUnit): void {
    if (e.dead) return;
    e.dead = true;

    if (e.telegraphLine) {
      this.fxGroup.remove(e.telegraphLine);
      e.telegraphLine = undefined;
    }
    if (e.telegraphState) {
      e.telegraphState.meshes.forEach((m) => this.fxGroup.remove(m));
      e.telegraphState.meshes = [];
    }
    this.entitiesGroup.remove(e.mesh);
    const idx = this.enemies.indexOf(e);
    if (idx >= 0) this.enemies.splice(idx, 1);

    if (e.isAlly) return;

    if (this.focusedEnemyId === e.id) {
      this.focusedEnemyId = null;
      if (this.hasCard('hunter_mark')) {
        this.spawnShockwave(e.x, e.z, 3.6, '#ff3b5c');
        for (const other of [...this.enemies]) {
          if (!other.isAlly && !other.dead && Math.hypot(other.x - e.x, other.z - e.z) < 3.5) {
            this.damageEnemy(other, this.getEffectiveAtk() * 1.4, 'fire', true, 0, 0, true);
          }
        }
      }
    }

    if (this.hasCard('venom_nova') && (e.burnTimer > 0 || e.poisonTimer > 0)) {
      this.spawnShockwave(e.x, e.z, 3.3, '#36f28f');
      for (const other of [...this.enemies]) {
        if (!other.isAlly && !other.dead && Math.hypot(other.x - e.x, other.z - e.z) < 3.2) {
          other.poisonTimer = Math.max(other.poisonTimer, 3.5);
          this.damageEnemy(other, this.getEffectiveAtk() * 1.15, 'acid', false, 0, 0, true);
        }
      }
    }

    this.killsInRoom += 1;
    this.totalKills += 1;
    // Controlled particle burst on Boss death so white bloom flash never obscures the arena!
    this.spawnBurstParticles(e.x, 1.0, e.z, e.isBoss ? 0xffb82e : 0xff5a36, e.isBoss ? 18 : 12);
    this.addScorchDecal(e.x, e.z, e.isBoss ? 3.5 : 1.4);

    // Erupt physical 3D Magnetized Gold Coins, XP Crystals, Soul Shards & Hearts!
    const goldOrbs = e.isBoss ? (e.isMiniBoss ? 4 : 6) : e.isElite ? 3 : 2;
    const shardOrbs = e.isBoss
      ? e.isMiniBoss
        ? 3
        : 5
      : e.isElite
        ? 1
        : Math.random() < 0.25
          ? 1
          : 0;
    const xpAmount = e.isBoss ? (e.isMiniBoss ? 85 : 150) : e.isElite ? 34 : 22;
    // Grant 50% XP immediately on kill so XP bar visibly surges right away, +50% via magnetic Cyan XP crystals!
    this.gainXp(Math.round(xpAmount * 0.5));
    const dropHeart =
      e.isBoss ||
      (e.isElite && Math.random() < 0.38) ||
      (this.hasInherited('scavenger_instinct') && Math.random() < 0.2);
    this.spawnLootBurst(e.x, e.z, goldOrbs, shardOrbs, Math.round(xpAmount * 0.5), e.isBoss, e.isMiniBoss, e.isElite, dropHeart);

    this.score += (e.isBoss ? 3800 : e.isElite ? 450 : 220) * (1 + Math.min(3.0, this.combo * 0.05));

    let killCharge = e.isBoss ? 55 : e.isElite ? 15 : 10;
    if (this.hasCard('mana_harvester')) killCharge *= 1.4;
    if (this.hasInherited('draconic_aura')) {
      killCharge += 8;
      this.healPlayer(Math.round(this.maxHp * 0.03));
    }
    if (this.hasInherited('soul_siphon')) {
      killCharge += 10;
      this.healPlayer(Math.round(this.maxHp * 0.035));
      const nextFoe = this.findNearestEnemy(e.x, e.z, 11);
      if (nextFoe) {
        this.spawnLightningArc(e.x, e.z, nextFoe.x, nextFoe.z);
        this.damageEnemy(nextFoe, this.getEffectiveAtk() * 0.9, 'necro', false, 0, 0, true);
      }
    }
    if (this.hasCard('crimson_fang')) this.healPlayer(5);
    this.ultCharge = Math.min(100, this.ultCharge + killCharge);

    if (e.isBoss) {
      sfx.playLevelUp();
      this.hitStopTimer = 0.065;
      this.shakeIntensity = 0.65;
      this.spawnShockwave(e.x, e.z, 6.2, '#ffce38');
      this.addFloatingText(e.x, 3.0, e.z, e.isMiniBoss ? 'MINI-BOSS TUMBANG!' : 'NAGA PURBA TUMBANG!', '#ffd43b', 1.45);
    }
  }

  private spawnLootBurst(
    x: number,
    z: number,
    goldCount: number,
    shardCount: number,
    xpAmount: number,
    isBoss?: boolean,
    isMiniBoss?: boolean,
    isElite?: boolean,
    dropHeart = false
  ): void {
    const scavMult = this.hasInherited('scavenger_instinct') ? 1.4 : 1;
    const shardMult =
      (this.hasInherited('scavenger_instinct') ? 1.25 : 1) *
      (1 + this.perm.shardLv * 0.15) *
      (this.blessingId === 'fate_dice' ? 1.25 : 1);

    const makeOrb = (kind: 'gold' | 'shard' | 'heart' | 'xp', val: number) => {
      const col =
        kind === 'gold'
          ? 0xffd43b
          : kind === 'shard'
            ? 0xc084fc
            : kind === 'xp'
              ? 0x44ddff
              : 0xff4d6d;
      const geo =
        kind === 'gold'
          ? new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10)
          : kind === 'xp'
            ? new THREE.OctahedronGeometry(0.18, 0)
            : new THREE.OctahedronGeometry(0.24, 0);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.35,
          roughness: 0.2,
          metalness: 0.6,
        })
      );
      mesh.position.set(x, 0.85, z);
      this.fxGroup.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 2.8;
      this.lootOrbs.push({
        kind,
        value: val,
        x,
        y: 0.85,
        z,
        vx: Math.cos(ang) * spd,
        vy: 4.2 + Math.random() * 2.2,
        vz: Math.sin(ang) * spd,
        age: 0,
        mesh,
      });
    };

    for (let i = 0; i < goldCount; i++) {
      makeOrb('gold', Math.round((8 + this.floor * 3) * scavMult));
    }
    const baseShardVal = isBoss ? (isMiniBoss ? 4 : 5) : isElite ? 3 : 1;
    for (let i = 0; i < shardCount; i++) {
      makeOrb('shard', Math.max(1, Math.round(baseShardVal * shardMult)));
    }
    // Always drop visible Cyan XP Crystals so leveling is tactile and obvious!
    const xpOrbs = isBoss ? 4 : isElite ? 2 : 1;
    const perXp = Math.max(8, Math.round(xpAmount / xpOrbs));
    for (let i = 0; i < xpOrbs; i++) {
      makeOrb('xp', perXp);
    }
    if (dropHeart) {
      makeOrb('heart', Math.round(this.maxHp * 0.14));
    }
  }

  private updateLootOrbs(dt: number, elapsed: number): void {
    const magnetRange = this.portalOpen ? 30.0 : 8.2;
    for (let i = this.lootOrbs.length - 1; i >= 0; i--) {
      const o = this.lootOrbs[i];
      o.age += dt;
      o.mesh.rotation.y = elapsed * 4.5 + i;

      if (o.y > 0.35 || o.vy > 0) {
        o.vy -= 14 * dt;
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        o.y = Math.max(0.32, o.y + o.vy * dt);
        if (o.y <= 0.32) {
          o.vx *= 0.4;
          o.vz *= 0.4;
          o.vy = 0;
        }
      }

      const dx = this.playerX - o.x;
      const dz = this.playerZ - o.z;
      const dist = Math.hypot(dx, dz);
      if (o.age > 0.22 && dist < magnetRange) {
        const pull = (this.portalOpen ? 20 : 14) * dt;
        o.x += (dx / Math.max(0.1, dist)) * pull;
        o.z += (dz / Math.max(0.1, dist)) * pull;
      }

      o.mesh.position.set(o.x, o.y + Math.sin(elapsed * 6 + i) * 0.08, o.z);

      if (dist < 1.15 && o.age > 0.16) {
        if (o.kind === 'gold') this.gold += o.value;
        else if (o.kind === 'shard') this.shardsEarned += o.value;
        else if (o.kind === 'xp') this.gainXp(o.value);
        else this.healPlayer(o.value);

        sfx.playGemPickup(this.gemStreak++);
        this.gemStreakTimer = 1.1;
        this.fxGroup.remove(o.mesh);
        this.lootOrbs.splice(i, 1);
      }
    }
  }

  private openExitPortal(): void {
    this.portalOpen = true;
    (this.portalRing.material as THREE.MeshBasicMaterial).opacity = 0.92;
    sfx.playLevelUp();
    this.showBanner('RUANGAN BERSIH · KETUK ATAU MASUKI PORTAL UTARA!', 'perfect', 4.5);
    this.pushHudSnapshot();
  }

  private updateEnemies(dt: number, elapsed: number): void {
    const auraSlow = this.hasInherited('draconic_aura') ? 0.85 : 1;

    for (const e of [...this.enemies]) {
      if (e.dead || e.hp <= 0) continue;

      if (e.isAlly) {
        e.allyLife -= dt;
        if (e.allyLife <= 0) {
          e.dead = true;
          this.entitiesGroup.remove(e.mesh);
          const idx = this.enemies.indexOf(e);
          if (idx >= 0) this.enemies.splice(idx, 1);
          continue;
        }
      }

      if (e.flashTimer > 0) e.flashTimer -= dt;
      if (e.blinkCooldown > 0) e.blinkCooldown -= dt;
      if ((e.armorBrokenTimer ?? 0) > 0) e.armorBrokenTimer = Math.max(0, (e.armorBrokenTimer ?? 0) - dt);
      if ((e.slowTimer ?? 0) > 0) e.slowTimer = Math.max(0, (e.slowTimer ?? 0) - dt);

      // Burn & Poison DoT
      if (e.burnTimer > 0 || e.poisonTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.poisonTimer = Math.max(0, e.poisonTimer - dt);
        e.dotTick -= dt;
        if (e.dotTick <= 0) {
          e.dotTick = 0.55;
          const dotDmg = (e.burnTimer > 0 ? 12 : 0) + (e.poisonTimer > 0 ? 10 : 0);
          if (dotDmg > 0) {
            this.damageEnemy(e, dotDmg, e.burnTimer > 0 ? 'fire' : 'acid', false, 0, 0, true);
            if (e.hp <= 0) continue;
          }
        }
      }

      // Knockback + CHASM FALL + WALL-SLAM!
      const kbSpeed = Math.hypot(e.kbVx, e.kbVz);
      if (kbSpeed > 0.3) {
        const nextX = e.x + e.kbVx * dt;
        const nextZ = e.z + e.kbVz * dt;
        e.kbVx *= Math.pow(0.05, dt);
        e.kbVz *= Math.pow(0.05, dt);

        if (!e.isBoss && kbSpeed > 2.2) {
          let fellInChasm = false;
          for (const bw of this.boxWalls) {
            if (
              bw.isChasm &&
              Math.abs(nextX - bw.x) < bw.halfW + 0.25 &&
              Math.abs(nextZ - bw.z) < bw.halfD + 0.25
            ) {
              fellInChasm = true;
              break;
            }
          }
          if (fellInChasm) {
            this.spawnBurstParticles(nextX, 0.3, nextZ, 0xff541e, 20);
            this.spawnShockwave(nextX, nextZ, 3.0, '#ff6b2b');
            this.addFloatingText(nextX, 1.8, nextZ, 'JATUH KE JURANG!', '#ff9f1c', 1.35);
            sfx.playWallSlam();
            e.hp = 0;
            this.handleEnemyDeath(e);
            continue;
          }
        }

        let slammed =
          Math.abs(nextX) > ARENA_HALF_X - e.radius || Math.abs(nextZ) > ARENA_HALF_Z - e.radius;
        if (!slammed) {
          for (const pil of this.pillars) {
            if (Math.hypot(nextX - pil.x, nextZ - pil.z) < pil.radius + e.radius) {
              slammed = true;
              break;
            }
          }
        }
        if (!slammed) {
          for (const bw of this.boxWalls) {
            if (
              !bw.isChasm &&
              Math.abs(nextX - bw.x) < bw.halfW + e.radius &&
              Math.abs(nextZ - bw.z) < bw.halfD + e.radius
            ) {
              slammed = true;
              break;
            }
          }
        }

        const resolved = this.resolveArenaAndPillars(nextX, nextZ, e.radius);
        e.x = resolved.x;
        e.z = resolved.z;

        if (slammed && kbSpeed > 3.8 && e.stunTimer <= 0.2) {
          e.kbVx = 0;
          e.kbVz = 0;
          e.stunTimer = 1.75;
          const slamBonus = this.hasCard('wall_breaker') ? 2.2 : 1.55;
          sfx.playWallSlam();
          this.hitStopTimer = 0.035;
          this.shakeIntensity = 0.38;
          this.spawnShockwave(e.x, e.z, 3.2, '#ffbe2e');
          this.spawnBurstParticles(e.x, 1.1, e.z, 0xffbe2e, 14);
          this.addFloatingText(e.x, 2.5, e.z, 'WALL SLAM · STUN!', '#ff9f1c', 1.32);
          this.damageEnemy(e, this.getEffectiveAtk() * slamBonus, 'physical', true, 0, 0, true);
          if (e.hp <= 0) continue;
        }
      }

      if (e.stunRing) {
        e.stunRing.visible = e.stunTimer > 0;
        if (e.stunTimer > 0) e.stunRing.rotation.z += dt * 5;
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
      } else if (e.isAlly) {
        const foe = this.findNearestEnemy(e.x, e.z, 25);
        if (foe) {
          const dir = this.computeSteeredDir(e.x, e.z, foe.x, foe.z, e.radius);
          const dist = Math.hypot(foe.x - e.x, foe.z - e.z);
          e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
          if (dist > e.range) {
            const res = this.resolveArenaAndPillars(
              e.x + dir.x * e.speed * dt,
              e.z + dir.z * e.speed * dt,
              e.radius
            );
            e.x = res.x;
            e.z = res.z;
          } else {
            e.attackCooldown -= dt;
            if (e.attackCooldown <= 0) {
              e.attackCooldown = 0.72;
              this.damageEnemy(foe, e.atk, 'necro', false, dir.x * 3, dir.z * 3, true);
            }
          }
        }
      } else if (e.isBoss && !e.isMiniBoss) {
        this.updateDragonBossAI(e, dt, elapsed);
      } else {
        this.updateSmartMonsterAI(e, dt, elapsed, auraSlow);
      }

      e.mesh.position.set(e.x, 0, e.z);
      const isWalking =
        !e.isBoss && e.stunTimer <= 0 && Math.hypot(this.playerX - e.x, this.playerZ - e.z) > e.range * 0.85;
      animateRigLimbs(e.mesh, elapsed + e.id * 0.7, isWalking, e.chargeTimer > 0 ? 0.6 : 0, e.flashTimer > 0);

      if (e.hpFill && e.hpBg) {
        const ratio = THREE.MathUtils.clamp(e.hp / e.maxHp, 0, 1);
        e.hpFill.scale.x = Math.max(0.001, ratio);
        e.hpFill.position.x = -(1 - ratio) * 0.56;
        e.hpBg.lookAt(this.camera.position);
        e.hpFill.lookAt(this.camera.position);
      }
    }
  }

  /**
   * 10x HARDER SMART TACTICAL AI:
   * - Obstacle steering around walls/pillars/lava
   * - Squad pincer flanking (+/- 48 deg)
   * - Ranged kiting + Cultist Shadow-Blink + Ally Shield Buffs
   * - Bone Archer Sniper Laser Lock (26-speed rail-arrow) + 5-arrow fans
   * - Shadow Assassin Stealth-Backstab Teleport behind player!
   * - Orc Bull-Rush + Seismic Shockwave Slam!
   * - Magma Golem / Mini-Boss 10-way spiral bullet-hell + splitting boulders!
   */
  private updateSmartMonsterAI(e: EnemyUnit, dt: number, elapsed: number, auraSlow: number): void {
    const dx = this.playerX - e.x;
    const dz = this.playerZ - e.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));

    // 1. Bone Archer Sniper Laser Lock!
    if (e.kind === 'bone_archer' && e.snipeWindup > 0) {
      e.snipeWindup -= dt;
      e.snipeAngle = this.predictAimAngle(e.x, e.z, 26);
      e.mesh.rotation.y = e.snipeAngle;
      if (e.telegraphLine) {
        e.telegraphLine.rotation.z = -e.snipeAngle;
        e.telegraphLine.position.set(
          e.x + Math.sin(e.snipeAngle) * 7.5,
          0.08,
          e.z + Math.cos(e.snipeAngle) * 7.5
        );
      }
      if (e.snipeWindup <= 0) {
        if (e.telegraphLine) {
          this.fxGroup.remove(e.telegraphLine);
          e.telegraphLine = undefined;
        }
        // Blazing 26-speed Piercing Rail-Arrow!
        this.fireEnemyProjectile(e.x, e.z, e.snipeAngle, Math.round(e.atk * 1.35), 0xff1e42, 26);
        this.spawnBurstParticles(e.x, 1.1, e.z, 0xff2a4b, 6);
      }
      return;
    }

    // 2. Shadow Assassin Stealth Teleport Backstab!
    if (e.kind === 'shadow_stalker' && e.stealthTimer > 0) {
      e.stealthTimer -= dt;
      e.mesh.visible = Math.floor(elapsed * 20) % 2 === 0;
      if (e.stealthTimer <= 0) {
        e.mesh.visible = true;
        // Blink right behind player's facing direction!
        const behindX = this.playerX - Math.sin(this.playerAngle) * 2.1;
        const behindZ = this.playerZ - Math.cos(this.playerAngle) * 2.1;
        const safe = this.resolveArenaAndPillars(behindX, behindZ, e.radius);
        e.x = safe.x;
        e.z = safe.z;
        this.spawnBurstParticles(e.x, 1.0, e.z, 0xff0055, 12);
        this.addFloatingText(e.x, 2.2, e.z, 'SERGAPAN BELAKANG!', '#ff2a6d', 1.12);
        e.chargeWindup = 0.38;
        const ndx = this.playerX - e.x;
        const ndz = this.playerZ - e.z;
        const nd = Math.max(0.1, Math.hypot(ndx, ndz));
        e.chargeDirX = ndx / nd;
        e.chargeDirZ = ndz / nd;
      }
      return;
    }

    // 3. Bull-Rush / Shadow Lunge Execution + Seismic Slam!
    if (e.chargeWindup > 0) {
      e.chargeWindup -= dt;
      if (e.chargeWindup <= 0) {
        if (e.telegraphLine) {
          this.fxGroup.remove(e.telegraphLine);
          e.telegraphLine = undefined;
        }
        e.chargeTimer = 0.36;
      }
      return;
    }
    if (e.chargeTimer > 0) {
      e.chargeTimer -= dt;
      const rushSpd = e.kind === 'shadow_stalker' ? 17.0 : 14.5;
      const res = this.resolveArenaAndPillars(
        e.x + e.chargeDirX * rushSpd * dt,
        e.z + e.chargeDirZ * rushSpd * dt,
        e.radius
      );
      e.x = res.x;
      e.z = res.z;
      if (Math.hypot(this.playerX - e.x, this.playerZ - e.z) < e.radius + 0.9) {
        if (this.parryWindowTimer > 0) {
          this.triggerPerfectDeflect();
        } else {
          this.damagePlayer(Math.round(e.atk * 1.32), `Terjangan Maut ${e.name}`, true, e);
        }
        e.chargeTimer = 0;
      }
      if (e.chargeTimer <= 0 && e.kind === 'orc_brute') {
        // Seismic Ground Slam at end of Bull-Rush!
        this.spawnShockwave(e.x, e.z, 3.1, '#ff6b2b');
        if (Math.hypot(this.playerX - e.x, this.playerZ - e.z) < 3.0) {
          this.damagePlayer(Math.round(e.atk * 1.15), `Hantaman Seismik ${e.name}`, true, e);
        }
      }
      return;
    }

    // Special Triggers (including distinct Mini-Boss Archetypes per Floor!)
    e.specialTimer -= dt;
    if (e.specialTimer <= 0) {
      if (e.isMiniBoss && e.kind === 'cultist') {
        // INKUISITOR BADAI (Floor 2 / 5 / 8): Storm Teleport + 8-Way Lightning Nova + Twin Storm Mortars!
        e.specialTimer = 2.6;
        const bx = THREE.MathUtils.clamp(-this.playerX * 0.7, -7.5, 7.5);
        const bz = THREE.MathUtils.clamp(-this.playerZ * 0.55, -8.5, 5.5);
        const safe = this.resolveArenaAndPillars(bx, bz, e.radius);
        this.spawnBurstParticles(e.x, 1.1, e.z, 0x38e2f6, 12);
        e.x = safe.x;
        e.z = safe.z;
        this.spawnShockwave(e.x, e.z, 4.2, '#44ddff');
        this.addFloatingText(e.x, 2.6, e.z, 'BADAI INKUISITOR!', '#44ddff', 1.15);
        for (let k = 0; k < 8; k++) {
          this.fireEnemyProjectile(e.x, e.z, (k * Math.PI * 2) / 8 + elapsed, Math.round(e.atk * 0.85), 0x38e2f6, 12.6);
        }
        this.spawnEnemyMortar(this.playerX, this.playerZ, Math.round(e.atk * 1.15), 2.5, true);
        return;
      }
      if (e.isMiniBoss && e.kind === 'shadow_stalker') {
        // ALGOJO BAYANGAN (Floor 3 / 6 / 9): Phantom Cross-Slash Fan + Shadow Backstab!
        e.specialTimer = 2.4;
        const aim = this.predictAimAngle(e.x, e.z, 17.5);
        for (const off of [-0.44, -0.22, 0, 0.22, 0.44]) {
          this.fireEnemyProjectile(e.x, e.z, aim + off, Math.round(e.atk * 0.9), 0xc084fc, 16.5);
        }
        e.stealthTimer = 0.48;
        this.addFloatingText(e.x, 2.5, e.z, 'TEBASAN ALGOJO!', '#e879f9', 1.15);
        return;
      }
      if (e.kind === 'orc_brute' && dist < 7.8 && dist > 2.0) {
        e.specialTimer = e.isElite ? 2.6 : 3.5;
        e.chargeWindup = 0.45;
        const predAng = this.predictAimAngle(e.x, e.z, 14.5);
        e.chargeDirX = Math.sin(predAng);
        e.chargeDirZ = Math.cos(predAng);
        e.mesh.rotation.y = predAng;
        const lane = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 6.8),
          new THREE.MeshBasicMaterial({
            color: 0xff2a4b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.52,
          })
        );
        lane.rotation.x = -Math.PI / 2;
        lane.rotation.z = -predAng;
        lane.position.set(e.x + e.chargeDirX * 3.4, 0.055, e.z + e.chargeDirZ * 3.4);
        this.fxGroup.add(lane);
        e.telegraphLine = lane;
        return;
      }
      if (e.kind === 'shadow_stalker' && dist < 11) {
        e.specialTimer = e.isElite ? 3.4 : 4.4;
        e.stealthTimer = 0.55;
        this.spawnBurstParticles(e.x, 1.0, e.z, 0x3b486b, 8);
        return;
      }
      if (e.kind === 'bone_archer' && dist < 13) {
        e.specialTimer = e.isElite ? 3.2 : 4.2;
        e.snipeWindup = 0.58;
        e.snipeAngle = this.predictAimAngle(e.x, e.z, 26);
        const laser = new THREE.Mesh(
          new THREE.PlaneGeometry(0.14, 15),
          new THREE.MeshBasicMaterial({
            color: 0xff1e42,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          })
        );
        laser.rotation.x = -Math.PI / 2;
        laser.rotation.z = -e.snipeAngle;
        laser.position.set(
          e.x + Math.sin(e.snipeAngle) * 7.5,
          0.08,
          e.z + Math.cos(e.snipeAngle) * 7.5
        );
        this.fxGroup.add(laser);
        e.telegraphLine = laser;
        return;
      }
      if (e.kind === 'cultist') {
        e.specialTimer = 4.2;
        // Buff nearby ally with Arcane Shield + drop cascading Mortar tracking player!
        for (const ally of this.enemies) {
          if (ally.id !== e.id && !ally.isAlly && !ally.dead && Math.hypot(ally.x - e.x, ally.z - e.z) < 7.5) {
            ally.shieldHp = Math.max(ally.shieldHp, Math.round(ally.maxHp * 0.45));
            if (ally.shieldOrb) ally.shieldOrb.visible = true;
            this.addFloatingText(ally.x, 2.3, ally.z, 'PERISAI KULTIS!', '#c084fc', 0.95);
            break;
          }
        }
        this.spawnEnemyMortar(this.playerX + this.playerVx * 0.4, this.playerZ + this.playerVz * 0.4, Math.round(e.atk * 1.15), 2.35);
      }
      if (e.kind === 'magma_golem') {
        e.specialTimer = e.isMiniBoss ? 2.2 : 3.2;
        const count = e.isMiniBoss ? 10 : 8;
        const baseA = elapsed * 1.3;
        this.spawnShockwave(e.x, e.z, 3.8, '#ff6a00');
        for (let k = 0; k < count; k++) {
          this.fireEnemyProjectile(
            e.x,
            e.z,
            baseA + (k * Math.PI * 2) / count,
            Math.round(e.atk * 0.78),
            0xff6a00,
            11.4
          );
        }
        // Splitting Lava Boulder aimed at predicted player pos!
        const bAng = this.predictAimAngle(e.x, e.z, 12.2);
        this.fireEnemyProjectile(e.x, e.z, bAng, e.atk, 0xff922b, 12.2, true);
      }
    }

    // Smart Movement: Active Sprint-Kiting for Ranged + Wide Pincer Flanking for Melee!
    const isRanged = e.kind === 'bone_archer' || e.kind === 'cultist';
    const chillMult = (e.slowTimer ?? 0) > 0 ? 0.68 : 1;
    const spd = e.speed * auraSlow * chillMult;

    if (isRanged && dist < 5.8) {
      // Cultist Shadow-Blink escape when cornered!
      if (e.kind === 'cultist' && dist < 3.8 && e.blinkCooldown <= 0) {
        e.blinkCooldown = 5.0;
        const bx = THREE.MathUtils.clamp(-this.playerX * 0.75, -8.5, 8.5);
        const bz = THREE.MathUtils.clamp(-this.playerZ * 0.65, -9.5, 6.5);
        const safe = this.resolveArenaAndPillars(bx, bz, e.radius);
        this.spawnBurstParticles(e.x, 1.0, e.z, 0xc084fc, 10);
        e.x = safe.x;
        e.z = safe.z;
        this.addFloatingText(e.x, 2.2, e.z, 'BLINK!', '#e879f9', 1.0);
      } else {
        // Active Sprint-Backpedal + Side-Strafe Kiting (1.32x retreat burst so archers visibly kite!)
        const awayAng = Math.atan2(-dx, -dz) + e.flankSide * 0.58;
        const res = this.resolveArenaAndPillars(
          e.x + Math.sin(awayAng) * spd * 1.32 * dt,
          e.z + Math.cos(awayAng) * spd * 1.32 * dt,
          e.radius
        );
        e.x = res.x;
        e.z = res.z;
      }
    } else if (dist > e.range * 0.92) {
      // Squad Pincer Flanking target offset for melee units!
      let tx = this.playerX;
      let tz = this.playerZ;
      if (!isRanged && dist > 2.8) {
        const perpX = (-dz / dist) * e.flankSide * 3.3;
        const perpZ = (dx / dist) * e.flankSide * 3.3;
        tx += perpX;
        tz += perpZ;
      }
      const dir = this.computeSteeredDir(e.x, e.z, tx, tz, e.radius);
      const res = this.resolveArenaAndPillars(
        e.x + dir.x * spd * dt,
        e.z + dir.z * spd * dt,
        e.radius
      );
      e.x = res.x;
      e.z = res.z;
    }

    e.mesh.rotation.y = Math.atan2(dx, dz);

    // Basic Attacks (Predictive Lead-Aimed!)
    e.attackCooldown -= dt;
    if (dist <= e.range && e.attackCooldown <= 0) {
      if (e.kind === 'bone_archer') {
        e.attackCooldown = e.isElite ? 1.15 : 1.45;
        const leadAng = this.predictAimAngle(e.x, e.z, 15.2);
        const fan = e.isElite ? [-0.28, -0.14, 0, 0.14, 0.28] : [-0.16, 0, 0.16];
        for (const off of fan) {
          this.fireEnemyProjectile(e.x, e.z, leadAng + off, e.atk, 0xff4d4d, 15.2);
        }
      } else if (e.kind === 'cultist') {
        e.attackCooldown = e.isElite ? 1.25 : 1.55;
        const leadAng = this.predictAimAngle(e.x, e.z, 13.5);
        this.fireEnemyProjectile(e.x, e.z, leadAng - 0.12, e.atk, 0xe879f9, 13.5);
        this.fireEnemyProjectile(e.x, e.z, leadAng + 0.12, e.atk, 0xe879f9, 13.5);
      } else if (dist <= e.range + 0.35) {
        e.attackCooldown = 0.85;
        if (this.parryWindowTimer > 0) this.triggerPerfectDeflect();
        else this.damagePlayer(e.atk, `Dihantam ${e.name}`, true, e);
      }
    }
  }

  /**
   * 3-PHASE NIGHTMARE ANCIENT DRAGON BOSS AI!
   */
  private updateDragonBossAI(boss: EnemyUnit, dt: number, elapsed: number): void {
    const ud = boss.mesh.userData as AnimatedRigUserData;
    if (ud.wingL && ud.wingR) {
      const flap = Math.sin(elapsed * 5.8) * 0.3;
      ud.wingL.rotation.z = flap;
      ud.wingR.rotation.z = -flap;
    }

    const bossArchetype = (this.floor - 1) % 3; // 0: Ignisvar/Magma, 1: Voltaryx/Storm, 2: Malakor/Eclipse
    const hpPct = boss.hp / boss.maxHp;
    if ((boss.bossPhase ?? 1) === 1 && hpPct <= 0.65) {
      boss.bossPhase = 2;
      boss.speed *= 1.2;
      sfx.playDragonRoar();
      this.shakeIntensity = 0.55;
      if (bossArchetype === 0) {
        // IGNISVAR: Ignites all oil pools & hurls 6 Splitting Magma Boulders!
        this.showBanner(`FASE 2 · LAUTAN BARA ${boss.name}!`, 'warn', 2.8);
        this.triggerElementalPoolsNear(0, 0, 22, 'fire');
        for (let k = 0; k < 6; k++) {
          this.fireEnemyProjectile(boss.x, boss.z, (k * Math.PI * 2) / 6, Math.round(boss.atk * 0.9), 0xff6a00, 11.2, true);
        }
      } else if (bossArchetype === 1) {
        // VOLTARYX: Activates Storm Aegis Shield (broken instantly by PARRY!) & electrifies pools + 4 Storm Pillars!
        boss.shieldHp = Math.round(boss.maxHp * 0.18);
        if (boss.shieldOrb) boss.shieldOrb.visible = true;
        this.showBanner(`FASE 2 · SEGEL PETIR ${boss.name} (PARRY UNTUK HANCURKAN)!`, 'warn', 3.2);
        this.triggerElementalPoolsNear(0, 0, 22, 'lightning');
        for (const [mx, mz] of [[-5.5, -3.5], [5.5, -3.5], [-5.5, 4.5], [5.5, 4.5]]) {
          this.spawnEnemyMortar(mx, mz, Math.round(boss.atk * 1.15), 2.8, true);
        }
      } else {
        // MALAKOR / ABYSS KING: Eclipse Runic Shield (broken by PARRY!) + Shadow Assassin Ambush + Void Spiral!
        boss.shieldHp = Math.round(boss.maxHp * 0.22);
        if (boss.shieldOrb) boss.shieldOrb.visible = true;
        this.showBanner(`FASE 2 · GERHANA ${boss.name} (PARRY UNTUK PECAHKAN SEGEL)!`, 'warn', 3.2);
        for (let k = 0; k < 12; k++) {
          this.fireEnemyProjectile(boss.x, boss.z, (k * Math.PI * 2) / 12, Math.round(boss.atk * 0.8), 0xc084fc, 12.6);
        }
        this.totalEnemiesInRoom += 2;
        this.spawnSummonPortal(-6.5, 2.0, 'shadow_stalker', true);
        this.spawnSummonPortal(6.5, 2.0, 'shadow_stalker', false);
      }
    } else if ((boss.bossPhase ?? 1) === 2 && hpPct <= 0.32) {
      boss.bossPhase = 3;
      boss.speed *= 1.18;
      sfx.playDragonRoar();
      this.shakeIntensity = 0.68;
      this.showBanner(`FASE 3 · KIAMAT ${boss.name}! PARRY UNTUK BALIKKAN SERANGAN!`, 'warn', 3.2);
      const col = bossArchetype === 1 ? 0x38e2f6 : bossArchetype === 2 ? 0xe879f9 : 0xff1e42;
      for (let k = 0; k < 14; k++) {
        this.fireEnemyProjectile(
          boss.x,
          boss.z,
          (k * Math.PI * 2) / 14,
          Math.round(boss.atk * 0.85),
          col,
          13.4,
          bossArchetype === 0 && k % 3 === 0
        );
      }
    }

    const phase = boss.bossPhase ?? 1;
    const ts = boss.telegraphState!;
    const dx = this.playerX - boss.x;
    const dz = this.playerZ - boss.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));

    if (ts.mode === 'none') {
      boss.mesh.rotation.y = Math.atan2(dx, dz);
      if (dist > 5.2) {
        const dir = this.computeSteeredDir(boss.x, boss.z, this.playerX, this.playerZ, boss.radius);
        const res = this.resolveArenaAndPillars(
          boss.x + dir.x * boss.speed * dt,
          boss.z + dir.z * boss.speed * dt,
          boss.radius
        );
        boss.x = res.x;
        boss.z = res.z;
      }

      // Sweeping 5-to-7 Fireball Lead-Aimed Bullet-Hell Fan!
      boss.attackCooldown -= dt;
      if (boss.attackCooldown <= 0) {
        boss.attackCooldown = phase === 3 ? 1.05 : phase === 2 ? 1.3 : 1.55;
        const ang = this.predictAimAngle(boss.x, boss.z, 14.5);
        const fan =
          phase === 3
            ? [-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54]
            : phase === 2
              ? [-0.42, -0.21, 0, 0.21, 0.42]
              : [-0.32, -0.16, 0, 0.16, 0.32];
        for (const off of fan) {
          this.fireEnemyProjectile(boss.x, boss.z, ang + off, Math.round(boss.atk * 0.78), 0xff6b2b, 14.5);
        }
      }

      boss.nextSkillTimer = (boss.nextSkillTimer ?? 2.4) - dt;
      if (boss.nextSkillTimer <= 0) {
        boss.nextSkillTimer = phase === 3 ? 2.2 : phase === 2 ? 2.85 : 3.5;
        ts.mode = 'windup';
        ts.timer = 0;
        ts.duration = phase === 3 ? 1.05 : phase === 2 ? 1.18 : 1.32;
        ts.pattern =
          phase === 3 && Math.random() < 0.5
            ? 'x_beam'
            : Math.random() < 0.52
              ? 'breath'
              : 'meteors';
        ts.angle = this.predictAimAngle(boss.x, boss.z, 18);
        ts.targets = [];
        ts.meshes = [];

        sfx.playDragonRoar();
        this.showBanner(
          ts.pattern === 'x_beam'
            ? 'X-BEAM KIAMAT NAGA · HINDARI SILANG MERAH!'
            : 'ZONA MERAH NAGA AKTIF · ELAK SEKARANG!',
          'warn',
          1.4
        );

        const addRedLane = (ang: number, laneW: number) => {
          const laneLen = 17.5;
          const lane = new THREE.Mesh(
            new THREE.PlaneGeometry(laneW, laneLen),
            new THREE.MeshBasicMaterial({
              color: 0xff1e2d,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.46,
            })
          );
          lane.rotation.x = -Math.PI / 2;
          lane.rotation.z = -ang;
          lane.position.set(
            boss.x + Math.sin(ang) * (laneLen * 0.5 + 0.8),
            0.065,
            boss.z + Math.cos(ang) * (laneLen * 0.5 + 0.8)
          );
          this.fxGroup.add(lane);
          ts.meshes.push(lane);
        };

        if (ts.pattern === 'breath') {
          addRedLane(ts.angle, 4.6);
        } else if (ts.pattern === 'x_beam') {
          addRedLane(ts.angle - 0.52, 3.6);
          addRedLane(ts.angle + 0.52, 3.6);
          addRedLane(ts.angle, 3.2);
        } else {
          const meteorCount = phase >= 2 ? 5 : 3;
          const spots: { x: number; z: number; r: number }[] = [
            { x: this.playerX + this.playerVx * 0.35, z: this.playerZ + this.playerVz * 0.35, r: 3.15 },
          ];
          for (let k = 1; k < meteorCount; k++) {
            const a = (k / (meteorCount - 1)) * Math.PI * 2 + elapsed;
            spots.push({
              x: THREE.MathUtils.clamp(this.playerX + Math.cos(a) * 4.4, -8.5, 8.5),
              z: THREE.MathUtils.clamp(this.playerZ + Math.sin(a) * 4.4, -9.8, 9.8),
              r: 2.85,
            });
          }
          ts.targets = spots;
          for (const sp of spots) {
            const fill = new THREE.Mesh(
              new THREE.CircleGeometry(sp.r, 28),
              new THREE.MeshBasicMaterial({
                color: 0xff1e2d,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.38,
              })
            );
            fill.rotation.x = -Math.PI / 2;
            fill.position.set(sp.x, 0.065, sp.z);
            const rim = new THREE.Mesh(
              new THREE.RingGeometry(sp.r - 0.16, sp.r, 28),
              new THREE.MeshBasicMaterial({
                color: 0xffbe2e,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.92,
              })
            );
            rim.rotation.x = -Math.PI / 2;
            rim.position.set(sp.x, 0.07, sp.z);
            this.fxGroup.add(fill, rim);
            ts.meshes.push(fill, rim);
          }
        }
      }
    } else {
      ts.timer += dt;
      const pct = Math.min(1, ts.timer / ts.duration);
      for (const m of ts.meshes) {
        (m.material as THREE.MeshBasicMaterial).opacity =
          0.34 + Math.sin(pct * Math.PI * 9) * 0.18 + pct * 0.36;
      }
      if (ts.timer >= ts.duration) {
        this.executeDragonTelegraphBlast(boss);
        ts.meshes.forEach((m) => this.fxGroup.remove(m));
        ts.meshes = [];
        ts.mode = 'none';
      }
    }
  }

  private executeDragonTelegraphBlast(boss: EnemyUnit): void {
    const ts = boss.telegraphState!;
    this.shakeIntensity = 0.65;
    sfx.playWallSlam();
    const bossElem: 'fire' | 'lightning' = this.floor === 2 ? 'lightning' : 'fire';
    const blastColor = bossElem === 'lightning' ? 0x44ddff : 0xff541e;

    const fireLane = (ang: number, halfW: number) => {
      const dirX = Math.sin(ang);
      const dirZ = Math.cos(ang);
      for (let step = 2; step <= 17; step += 2.2) {
        const bx = boss.x + dirX * step;
        const bz = boss.z + dirZ * step;
        this.spawnBurstParticles(bx, 0.9, bz, blastColor, 8);
        this.triggerElementalPoolsNear(bx, bz, 2.4, bossElem);
      }
      if (this.isPointInBreathLane(this.playerX, this.playerZ, boss.x, boss.z, dirX, dirZ, 18, halfW)) {
        if (this.parryWindowTimer > 0) this.triggerPerfectDeflect();
        else {
          const reduced = this.hasInherited('dragon_scale')
            ? Math.round(boss.atk * 0.72)
            : Math.round(boss.atk * 1.45);
          this.damagePlayer(reduced, `Semburan Maut ${boss.name}`, false);
        }
      }
      for (const minion of [...this.enemies]) {
        if (minion.id === boss.id || minion.isAlly || minion.dead) continue;
        if (this.isPointInBreathLane(minion.x, minion.z, boss.x, boss.z, dirX, dirZ, 18, halfW + 0.3)) {
          this.addFloatingText(minion.x, 2.5, minion.z, 'FRIENDLY FIRE!', '#ffbe2e', 1.25);
          this.damageEnemy(minion, boss.atk * 3.4, bossElem, true, dirX * 9, dirZ * 9, true);
        }
      }
    };

    if (ts.pattern === 'breath') {
      fireLane(ts.angle, 2.35);
    } else if (ts.pattern === 'x_beam') {
      fireLane(ts.angle - 0.52, 1.85);
      fireLane(ts.angle + 0.52, 1.85);
      fireLane(ts.angle, 1.65);
    } else {
      for (const sp of ts.targets) {
        this.spawnBurstParticles(sp.x, 0.9, sp.z, blastColor, 20);
        this.spawnShockwave(sp.x, sp.z, sp.r, bossElem === 'lightning' ? '#44ddff' : '#ff541e');
        this.addScorchDecal(sp.x, sp.z, sp.r * 0.9);
        this.triggerElementalPoolsNear(sp.x, sp.z, sp.r, bossElem);
        if (Math.hypot(this.playerX - sp.x, this.playerZ - sp.z) <= sp.r) {
          if (this.parryWindowTimer > 0) this.triggerPerfectDeflect();
          else {
            const reduced = this.hasInherited('dragon_scale')
              ? Math.round(boss.atk * 0.68)
              : Math.round(boss.atk * 1.35);
            this.damagePlayer(reduced, `Hantaman Meteor ${boss.name}`, false);
          }
        }
        for (const minion of [...this.enemies]) {
          if (minion.id === boss.id || minion.isAlly || minion.dead) continue;
          if (Math.hypot(minion.x - sp.x, minion.z - sp.z) <= sp.r + 0.45) {
            this.addFloatingText(minion.x, 2.5, minion.z, 'FRIENDLY FIRE!', '#ffbe2e', 1.25);
            this.damageEnemy(minion, boss.atk * 3.0, bossElem, true, 0, 0, true);
          }
        }
      }
    }

    if (this.enemies.filter((u) => !u.isAlly && !u.isBoss).length < 2 && boss.hp > boss.maxHp * 0.2) {
      this.totalEnemiesInRoom += 1;
      this.spawnSummonPortal((Math.random() - 0.5) * 14, -7.5, Math.random() < 0.5 ? 'orc_brute' : 'cultist', false);
    }
  }

  private isPointInBreathLane(
    px: number,
    pz: number,
    ox: number,
    oz: number,
    dirX: number,
    dirZ: number,
    maxLen: number,
    halfWidth: number
  ): boolean {
    const rx = px - ox;
    const rz = pz - oz;
    const forward = rx * dirX + rz * dirZ;
    if (forward < 0.5 || forward > maxLen) return false;
    const perp = Math.abs(rx * -dirZ + rz * dirX);
    return perp <= halfWidth;
  }

  private damagePlayer(
    rawDmg: number,
    cause: string,
    isPhysicalMelee: boolean,
    attacker?: EnemyUnit
  ): void {
    if (this.invulnTimer > 0 || this.hp <= 0) return;

    const v = VESSELS[this.vesselId];
    let dmg = rawDmg * (1 - v.stats.armor / 100);
    if (isPhysicalMelee && this.hasInherited('gelatinous_body')) dmg *= 0.75;

    if (isPhysicalMelee && attacker && this.hasInherited('heavy_counter')) {
      this.damageEnemy(attacker, rawDmg * 0.85, 'physical', false, 0, 0, true);
      this.addFloatingText(this.playerX, 2.2, this.playerZ, 'COUNTER!', '#ff8547', 1.1);
    }

    let finalDmg = Math.max(4, Math.round(dmg));
    this.invulnTimer = 0.18;
    this.shakeIntensity = 0.36;
    this.screenFlashAlpha = 0.38;
    this.screenFlashColor = '#ff2a4b';
    this.combo = Math.floor(this.combo * 0.4); // Getting hit drops stylish rank!
    this.lastDamageCause = cause;
    sfx.playHit(true);

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, finalDmg);
      this.shield -= absorbed;
      finalDmg -= absorbed;
      if (absorbed > 0) {
        this.addFloatingText(this.playerX, 2.0, this.playerZ, `PERISAI -${absorbed}`, '#44ddff', 0.95);
      }
    }

    if (finalDmg > 0) {
      this.hp -= finalDmg;
      this.addFloatingText(this.playerX, 1.85, this.playerZ, `-${finalDmg}`, '#ff4d6d', 1.2);
    }

    if (this.hp <= 0 && this.undyingAvailable) {
      this.undyingAvailable = false;
      this.hp = Math.round(this.maxHp * 0.35);
      this.invulnTimer = 2.5;
      sfx.playUltimate();
      this.spawnShockwave(this.playerX, this.playerZ, 6.2, '#56e4ff');
      this.showBanner('TEKAD TAK MATI AKTIF · BANGKIT DARI MAUT!', 'perfect', 2.8);
      for (const e of [...this.enemies]) {
        if (!e.isAlly && !e.dead && e.hp > 0 && Math.hypot(e.x - this.playerX, e.z - this.playerZ) < 6.0) {
          this.damageEnemy(e, this.getEffectiveAtk() * 2.0, 'necro', true, 0, -9, true);
        }
      }
      return;
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.paused = true;
      this.pushHudSnapshot();
      // ZERO death-farming: 0 kills = 0 Soul Shards!
      this.callbacks.onPlayerDied({
        floor: this.floor,
        room: this.room,
        level: this.runLevel,
        runTimeSec: Math.round(this.runElapsedSec),
        score: Math.round(this.score),
        kills: this.totalKills,
        gold: this.gold,
        shardsEarned: this.shardsEarned,
        vesselId: this.vesselId,
        inheritedSkillId: this.inheritedSkillId,
        acquiredCards: [...this.acquiredCards],
        cause: this.lastDamageCause,
      });
    }
  }

  private resolveArenaAndPillars(x: number, z: number, radius: number): { x: number; z: number } {
    let rx = THREE.MathUtils.clamp(x, -ARENA_HALF_X + radius, ARENA_HALF_X - radius);
    let rz = THREE.MathUtils.clamp(z, -ARENA_HALF_Z + radius, ARENA_HALF_Z - radius);

    for (const pil of this.pillars) {
      const dx = rx - pil.x;
      const dz = rz - pil.z;
      const dist = Math.hypot(dx, dz);
      const minD = pil.radius + radius;
      if (dist < minD && dist > 0.0001) {
        rx = pil.x + (dx / dist) * minD;
        rz = pil.z + (dz / dist) * minD;
      }
    }

    for (const bw of this.boxWalls) {
      const exW = bw.halfW + radius;
      const exD = bw.halfD + radius;
      const dx = rx - bw.x;
      const dz = rz - bw.z;
      if (Math.abs(dx) < exW && Math.abs(dz) < exD) {
        const penX = exW - Math.abs(dx);
        const penZ = exD - Math.abs(dz);
        if (penX < penZ) rx = bw.x + (dx >= 0 ? exW : -exW);
        else rz = bw.z + (dz >= 0 ? exD : -exD);
      }
    }
    return { x: rx, z: rz };
  }

  private findNearestEnemy(x: number, z: number, maxRange: number): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDist = maxRange;
    for (const e of this.enemies) {
      if (e.isAlly || e.dead || e.hp <= 0) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // ==========================================================
  // 3D COMBAT VFX GENERATORS (SLASH ARCS, LIGHTNING, SHOCKWAVES!)
  // ==========================================================
  private spawnSlashArc(x: number, z: number, angle: number, size: number, color: number): void {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: getSlashArcTexture(),
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -angle + Math.PI;
    mesh.position.set(x, 1.05, z);
    this.fxGroup.add(mesh);
    this.slashEffects.push({ mesh, life: 0.16, maxLife: 0.16 });
  }

  private spawnShockwave(x: number, z: number, maxRadius: number, color: string): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.fxGroup.add(mesh);
    this.shockwaves.push({ mesh, life: 0.34, maxLife: 0.34, maxRadius });
  }

  private spawnLightningArc(x1: number, z1: number, x2: number, z2: number): void {
    const pts: THREE.Vector3[] = [];
    const segs = 6;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : 0.45;
      pts.push(
        new THREE.Vector3(
          THREE.MathUtils.lerp(x1, x2, t) + (Math.random() - 0.5) * jitter,
          1.05 + (Math.random() - 0.5) * jitter * 0.6,
          THREE.MathUtils.lerp(z1, z2, t) + (Math.random() - 0.5) * jitter
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x80f7ff, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.fxGroup.add(line);
    this.lightningArcs.push({ line, life: 0.16 });
  }

  private addScorchDecal(x: number, z: number, size: number): void {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: getScorchDecalTexture(),
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(x, 0.022, z);
    this.arenaGroup.add(decal);
  }

  private spawnBurstParticles(x: number, y: number, z: number, color: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.fxGroup.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 5.8;
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 2.6 + Math.random() * 4.8,
        vz: Math.sin(ang) * spd,
        life: 0.4 + Math.random() * 0.25,
        maxLife: 0.65,
      });
    }
  }

  private addFloatingText(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    // Cap popups to 12 and stagger nearby hits vertically so numbers NEVER overlap into unreadable blobs
    let staggerY = 0;
    let staggerX = 0;
    for (const existing of this.floatTexts) {
      if (Math.hypot(existing.worldX - worldX, existing.worldZ - worldZ) < 1.35 && existing.life > 0.45) {
        staggerY += 0.46;
        staggerX += (this.floatTexts.length % 2 === 0 ? 0.35 : -0.35);
      }
    }
    if (this.floatTexts.length >= 12) this.floatTexts.shift();
    this.floatTexts.push({
      worldX: worldX + staggerX,
      worldY: worldY + Math.min(1.8, staggerY),
      worldZ,
      text,
      color,
      scale: Math.min(1.22, scale),
      life: 0.78,
      maxLife: 0.78,
    });
  }

  private updateCombatVfx(dt: number): void {
    for (let i = this.slashEffects.length - 1; i >= 0; i--) {
      const s = this.slashEffects[i];
      s.life -= dt;
      const pct = 1 - s.life / s.maxLife;
      s.mesh.scale.setScalar(0.75 + pct * 0.55);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - pct);
      if (s.life <= 0) {
        this.fxGroup.remove(s.mesh);
        this.slashEffects.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const pct = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.35 + pct * sw.maxRadius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - pct) * 0.9);
      if (sw.life <= 0) {
        this.fxGroup.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const la = this.lightningArcs[i];
      la.life -= dt;
      (la.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, la.life / 0.16);
      if (la.life <= 0) {
        this.fxGroup.remove(la.line);
        this.lightningArcs.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 12 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.08, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life / pt.maxLife));
      if (pt.life <= 0) {
        this.fxGroup.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life -= dt;
      ft.worldY += dt * 1.45;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  private renderInkOverlay(): void {
    const w = this.inkCanvas.width;
    const h = this.inkCanvas.height;
    const ctx = this.inkCtx;
    ctx.clearRect(0, 0, w, h);

    if (this.paused) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Parry Bullet-Time / Hit Vignette Flash
    if (this.screenFlashAlpha > 0.01) {
      ctx.save();
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, this.screenFlashColor);
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Floating virtual joystick indicator
    if (this.pointerActive) {
      const ox = this.joyOriginX * dpr;
      const oy = this.joyOriginY * dpr;
      const cx = this.joyCurrX * dpr;
      const cy = this.joyCurrY * dpr;

      ctx.save();
      ctx.beginPath();
      ctx.arc(ox, oy, 46 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 28, 52, 0.35)';
      ctx.fill();
      ctx.lineWidth = 2 * dpr;
      ctx.strokeStyle = 'rgba(68, 221, 255, 0.55)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 20 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 206, 56, 0.88)';
      ctx.fill();
      ctx.restore();
    }

    const proj = new THREE.Vector3();
    const isNarrowHud = w / Math.max(1, dpr) < 740;
    const hasBossHud = this.enemies.some((e) => e.isBoss && !e.dead && e.hp > 0);
    const padTop = (isNarrowHud ? (hasBossHud ? 198 : 150) : 96) * dpr;
    const padBot = 110 * dpr;
    for (const ft of this.floatTexts) {
      proj.set(ft.worldX, ft.worldY, ft.worldZ);
      proj.project(this.camera);
      if (proj.z >= 1) continue;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.45);

      ctx.save();
      ctx.globalAlpha = alpha;
      const px = Math.round(14 * ft.scale * dpr);
      ctx.font = `900 ${px}px "Chakra Petch", "Bahnschrift", sans-serif`;
      ctx.textAlign = 'center';
      // Measure actual rendered string width so wide callouts ("AIR TERSETRUM · STUN!") NEVER clip off screen edges!
      const halfTextW = Math.min(w * 0.46, ctx.measureText(ft.text).width * 0.52 + 16 * dpr);
      const sx = THREE.MathUtils.clamp((proj.x * 0.5 + 0.5) * w, halfTextW, Math.max(halfTextW, w - halfTextW));
      const sy = THREE.MathUtils.clamp((-proj.y * 0.5 + 0.5) * h, padTop, Math.max(padTop, h - padBot));
      ctx.lineWidth = 3.2 * dpr;
      ctx.strokeStyle = '#061326';
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }

  private pushHudSnapshot(): void {
    const v = VESSELS[this.vesselId];
    const bossUnit = this.enemies.find((e) => e.isBoss && e.hp > 0) || null;
    const focusedUnit =
      this.focusedEnemyId !== null
        ? this.enemies.find((e) => e.id === this.focusedEnemyId && !e.isAlly && !e.dead && e.hp > 0) || null
        : null;
    const cdBase = this.hasCard('phantom_boots') ? 1.25 : 1.9;

    this.callbacks.onHudUpdate({
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      level: this.runLevel,
      xp: this.runXp,
      xpToNext: this.xpToNext,
      runTimeSec: Math.floor(this.runElapsedSec),
      endlessMode: this.endlessMode,
      ultCharge: Math.floor(this.ultCharge),
      dashCooldownPct: THREE.MathUtils.clamp(1 - this.dashCooldown / cdBase, 0, 1),
      potions: this.potions,
      floor: this.floor,
      room: this.room,
      killsInRoom: this.killsInRoom,
      totalEnemiesInRoom: Math.max(this.killsInRoom, this.totalEnemiesInRoom),
      totalKills: this.totalKills,
      gold: this.gold,
      shardsEarned: this.shardsEarned,
      score: Math.round(this.score),
      combo: this.combo,
      comboRank: this.getComboRank(),
      frenzyActive: this.isFrenzy(),
      comboTimerPct: THREE.MathUtils.clamp(this.comboTimer / 3.5, 0, 1),
      atkPct: Math.round((this.getEffectiveAtk() / v.stats.atk) * 100),
      spdPct: Math.round((this.getEffectiveSpeed() / v.stats.speed) * 100),
      critPct: Math.round(this.getEffectiveCrit() * 100),
      roomCurse: this.roomCurseLabel,
      synergies: [...this.activeSynergies],
      focusedName: focusedUnit ? focusedUnit.name : null,
      shopOffers: this.getShopOffers(),
      boss: bossUnit
        ? {
            name: bossUnit.name,
            hp: Math.max(0, Math.round(bossUnit.hp)),
            maxHp: bossUnit.maxHp,
            telegraphing: bossUnit.telegraphState?.mode === 'windup',
            phase: bossUnit.bossPhase ?? 1,
          }
        : null,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      portalReady: this.portalOpen,
      undyingAvailable: this.undyingAvailable,
    });
  }

  private bindInputs(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const el = this.worldCanvas;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);

    this.inkCanvas.width = Math.round(w * dpr);
    this.inkCanvas.height = Math.round(h * dpr);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (this.paused) return;
    if (e.code === 'Space' || e.code === 'ShiftLeft') {
      e.preventDefault();
      this.triggerDash();
    } else if (e.code === 'KeyQ' || e.code === 'Enter') {
      this.triggerUltimate();
    } else if (e.code === 'KeyE' || e.code === 'KeyF') {
      this.useCrimsonPotion();
    } else if (e.code === 'Tab' || e.code === 'KeyR') {
      e.preventDefault();
      this.cycleFocusTarget();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.paused || this.pointerActive) return;
    sfx.unlock();
    this.pointerActive = true;
    this.pointerId = e.pointerId;
    this.pointerDownTime = performance.now();
    this.pointerMovedDist = 0;
    this.joyOriginX = e.clientX;
    this.joyOriginY = e.clientY;
    this.joyCurrX = e.clientX;
    this.joyCurrY = e.clientY;
    this.joyVecX = 0;
    this.joyVecZ = 0;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointerActive || e.pointerId !== this.pointerId) return;
    const dx = e.clientX - this.joyOriginX;
    const dy = e.clientY - this.joyOriginY;
    const maxR = 46;
    const dist = Math.hypot(dx, dy);
    this.pointerMovedDist = Math.max(this.pointerMovedDist, dist);
    if (dist > maxR) {
      this.joyCurrX = this.joyOriginX + (dx / dist) * maxR;
      this.joyCurrY = this.joyOriginY + (dy / dist) * maxR;
      this.joyVecX = dx / dist;
      this.joyVecZ = dy / dist;
    } else {
      this.joyCurrX = e.clientX;
      this.joyCurrY = e.clientY;
      this.joyVecX = dx / maxR;
      this.joyVecZ = dy / maxR;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.pointerId) {
      // Quick stationary tap on an enemy locks manual Priority Target Focus!
      if (!this.paused && performance.now() - this.pointerDownTime < 240 && this.pointerMovedDist < 14) {
        this.tryTapFocusAtScreen(e.clientX, e.clientY);
      }
      this.pointerActive = false;
      this.joyVecX = 0;
      this.joyVecZ = 0;
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.worldCanvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.dispose();
  }
}
