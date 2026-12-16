import * as THREE from 'three';
import { VesselId, VESSELS } from '../data/vessels';
import {
  createDungeonEnvironmentMap,
  getArmorPlateBumpMap,
  getContactShadowTexture,
  getDragonScaleBumpMap,
} from './textures3d';

export interface AnimatedRigUserData {
  weaponPivot?: THREE.Object3D;
  cape?: THREE.Object3D;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  body?: THREE.Object3D;
  orbs?: THREE.Object3D;
  jaw?: THREE.Object3D;
  hitFlashMats?: THREE.MeshStandardMaterial[];
}

function stdMat(
  color: THREE.ColorRepresentation,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    bumpMap?: THREE.Texture;
    bumpScale?: number;
    side?: THREE.Side;
  } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.4,
    metalness: opts.metalness ?? 0.28,
    emissive:
      opts.emissive !== undefined
        ? new THREE.Color(opts.emissive)
        : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.045,
    side: opts.side ?? THREE.FrontSide,
    envMapIntensity: 1.35,
  });
}

// ==========================================================
// SCULPTED PROCEDURAL GEOMETRY HELPERS (ZERO BOX/LEGO ART!)
// ==========================================================

function makeHeroicTorsoGeo(scale = 1): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32 * scale, 0.04 * scale),
    new THREE.Vector2(0.28 * scale, 0.28 * scale),
    new THREE.Vector2(0.42 * scale, 0.62 * scale),
    new THREE.Vector2(0.38 * scale, 0.78 * scale),
    new THREE.Vector2(0.18 * scale, 0.84 * scale),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

function makeRobeGeo(height = 1.15, bottomR = 0.56, topR = 0.28): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(bottomR, 0),
    new THREE.Vector2(bottomR * 0.88, height * 0.26),
    new THREE.Vector2(bottomR * 0.66, height * 0.58),
    new THREE.Vector2(topR * 1.15, height * 0.85),
    new THREE.Vector2(topR, height),
  ];
  return new THREE.LatheGeometry(pts, 16);
}

function makeCurvedHornGeo(len = 0.55, r = 0.09, bendX = 0.22, bendZ = -0.34): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bendX * 0.6, len * 0.52, bendZ * 0.45),
    new THREE.Vector3(bendX, len, bendZ),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, r, 7, false);
  // Taper tip to a crisp point
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / 8);
    const t = ringIdx / 10;
    const center = curve.getPoint(Math.min(1, t));
    const taper = Math.max(0.08, 1 - t * 0.92);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * taper,
      center.y + (pos.getY(i) - center.y) * taper,
      center.z + (pos.getZ(i) - center.z) * taper
    );
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBeveledBladeGeo(length = 1.15, width = 0.19): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width * 0.5, 0.08);
  shape.lineTo(width * 0.42, length * 0.78);
  shape.lineTo(0, length);
  shape.lineTo(-width * 0.42, length * 0.78);
  shape.lineTo(-width * 0.5, 0.08);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

function makeDoubleAxeGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.08, -0.14);
  s.quadraticCurveTo(-0.36, -0.34, -0.44, 0);
  s.quadraticCurveTo(-0.36, 0.34, -0.08, 0.14);
  s.lineTo(0.08, 0.14);
  s.quadraticCurveTo(0.36, 0.34, 0.44, 0);
  s.quadraticCurveTo(0.36, -0.34, 0.08, -0.14);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  return geo;
}

function makeKiteShieldGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.58);
  s.lineTo(0.42, 0.44);
  s.lineTo(0.38, -0.08);
  s.lineTo(0, -0.62);
  s.lineTo(-0.38, -0.08);
  s.lineTo(-0.42, 0.44);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
}

function makeScallopedWingGeo(span = 1.2, height = 0.8): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(span * 0.45, height * 0.65, span, height * 0.45);
  s.quadraticCurveTo(span * 0.85, height * 0.05, span * 0.68, -height * 0.28);
  s.quadraticCurveTo(span * 0.52, -height * 0.08, span * 0.36, -height * 0.34);
  s.quadraticCurveTo(span * 0.18, -height * 0.12, 0, -height * 0.25);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
}

function makeBillowingCapeMesh(
  w: number,
  h: number,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 4, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (h * 0.5 - y) / h; // 0 at shoulder, 1 at hem
    pos.setX(i, x * (0.72 + t * 0.52));
    pos.setZ(i, -Math.sin(t * Math.PI * 0.8) * 0.16 - Math.abs(x) * 0.12);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function addContactShadow(group: THREE.Group, radius = 0.9): void {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.55, radius * 2.55),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.016;
  group.add(shadow);
}

function makeArmoredLegs(
  bootColor: THREE.ColorRepresentation,
  greaveColor: THREE.ColorRepresentation,
  spread = 0.22,
  scale = 1
): { legL: THREE.Group; legR: THREE.Group } {
  const greaveMat = stdMat(greaveColor, { roughness: 0.42, metalness: 0.45 });
  const bootMat = stdMat(bootColor, { roughness: 0.35, metalness: 0.55 });

  const buildLeg = (side: number) => {
    const piv = new THREE.Group();
    piv.position.set(side * spread * scale, 0.54 * scale, 0);
    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11 * scale, 0.24 * scale, 6, 10),
      greaveMat
    );
    thigh.position.y = -0.18 * scale;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.125 * scale, 8, 8), bootMat);
    knee.position.set(0, -0.22 * scale, 0.06 * scale);
    const boot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11 * scale, 0.16 * scale, 6, 8),
      bootMat
    );
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.44 * scale, 0.08 * scale);
    piv.add(thigh, knee, boot);
    return piv;
  };

  return { legL: buildLeg(-1), legR: buildLeg(1) };
}

function enableShadows(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const mats: THREE.MeshStandardMaterial[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.material instanceof THREE.MeshStandardMaterial) {
        m.castShadow = true;
        m.receiveShadow = true;
        mats.push(m.material);
      }
    }
  });
  return mats;
}

export function animateRigLimbs(
  root: THREE.Object3D,
  elapsed: number,
  moving: boolean,
  swingAnim = 0,
  flashActive = false
): void {
  const ud = root.userData as AnimatedRigUserData;
  if (!ud) return;

  const walkCycle = moving ? Math.sin(elapsed * 14) : 0;
  if (ud.legL && ud.legR) {
    ud.legL.rotation.x = walkCycle * 0.65;
    ud.legR.rotation.x = -walkCycle * 0.65;
  }
  if (ud.armL) {
    ud.armL.rotation.x = -walkCycle * 0.42;
  }
  if (ud.body) {
    ud.body.position.y = moving
      ? Math.abs(Math.sin(elapsed * 14)) * 0.12
      : Math.sin(elapsed * 3.4) * 0.04;
  }
  if (ud.cape) {
    ud.cape.rotation.x = (moving ? 0.44 : 0.18) + Math.sin(elapsed * 11) * 0.13;
  }
  if (ud.wingL && ud.wingR) {
    const flap = Math.sin(elapsed * 6.4) * 0.25;
    ud.wingL.rotation.y = 0.28 + flap;
    ud.wingR.rotation.y = -0.28 - flap;
  }
  if (ud.orbs) {
    ud.orbs.rotation.y = elapsed * 2.4;
  }
  if (ud.jaw && swingAnim > 0) {
    ud.jaw.rotation.x = -0.58 - Math.sin(swingAnim * Math.PI) * 0.48;
  }
  if (ud.weaponPivot) {
    const baseRx = (ud.weaponPivot.userData.baseRotX as number | undefined) ?? 0;
    const baseRy = (ud.weaponPivot.userData.baseRotY as number | undefined) ?? 0;
    if (swingAnim > 0) {
      ud.weaponPivot.rotation.x = baseRx + Math.sin(swingAnim * Math.PI) * 1.15;
      ud.weaponPivot.rotation.y = baseRy - Math.sin(swingAnim * Math.PI) * 0.55;
    } else {
      ud.weaponPivot.rotation.x = baseRx + walkCycle * 0.2;
      ud.weaponPivot.rotation.y = baseRy;
    }
  }

  if (ud.hitFlashMats) {
    for (const mat of ud.hitFlashMats) {
      if (flashActive) {
        if (mat.userData.origEmissive === undefined) {
          mat.userData.origEmissive = mat.emissive.getHex();
          mat.userData.origEmissiveInt = mat.emissiveIntensity;
        }
        // Subtle crisp crimson-amber hit flash (NEVER pure white blow-out!)
        mat.emissive.setHex(0x882418);
        mat.emissiveIntensity = Math.min(0.68, Math.max(0.42, mat.userData.origEmissiveInt));
      } else if (mat.userData.origEmissive !== undefined) {
        mat.emissive.setHex(mat.userData.origEmissive);
        mat.emissiveIntensity = mat.userData.origEmissiveInt ?? 1;
        delete mat.userData.origEmissive;
        delete mat.userData.origEmissiveInt;
      }
    }
  }
}

// ==========================================================
// 8 SCULPTED 3D PLAYER VESSELS
// ==========================================================
export function buildVesselMesh(
  vesselId: VesselId,
  inheritedSkillId?: string | null
): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, 0.94);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);
  const ud: AnimatedRigUserData = { body: bodyPivot };
  const armorBump = getArmorPlateBumpMap();
  const scaleBump = getDragonScaleBumpMap();

  if (vesselId === 'slime') {
    const outerMat = stdMat(0x2ef088, {
      roughness: 0.08,
      metalness: 0.12,
      emissive: 0x0d5c2f,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.82,
    });
    const puddleMat = stdMat(0x18b862, {
      roughness: 0.12,
      emissive: 0x074020,
      transparent: true,
      opacity: 0.88,
    });

    const pts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.95, 0.05),
      new THREE.Vector2(0.76, 0.28),
      new THREE.Vector2(0.78, 0.72),
      new THREE.Vector2(0.64, 1.15),
      new THREE.Vector2(0.32, 1.44),
      new THREE.Vector2(0.0, 1.52),
    ];
    const slimeBody = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), outerMat);
    bodyPivot.add(slimeBody);

    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI * 2) / 6;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), puddleMat);
      drop.scale.set(1.25, 0.55, 1.25);
      drop.position.set(Math.cos(ang) * 0.86, 0.09, Math.sin(ang) * 0.86);
      bodyPivot.add(drop);
    }

    const coreGroup = new THREE.Group();
    coreGroup.position.y = 0.72;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      stdMat(0xd9ff66, { emissive: 0x6bff8e, emissiveIntensity: 2.3, roughness: 0.12 })
    );
    core.scale.set(0.82, 1.38, 0.82);
    coreGroup.add(core);
    bodyPivot.add(coreGroup);
    ud.orbs = coreGroup;

    const eyeMat = stdMat(0xfff77a, { emissive: 0xffd000, emissiveIntensity: 2.4 });
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeMat);
      eye.scale.set(1.15, 0.82, 0.7);
      eye.position.set(side * 0.25, 1.0, 0.62);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.14), puddleMat);
      brow.position.set(side * 0.25, 1.13, 0.65);
      brow.rotation.z = -side * 0.32;
      bodyPivot.add(eye, brow);
    });
  } else if (vesselId === 'goblin') {
    const skinMat = stdMat(0x69c944, { roughness: 0.45 });
    const hoodMat = stdMat(0x3a4963, { roughness: 0.52, metalness: 0.22, bumpMap: armorBump });
    const tunicMat = stdMat(0x2c364d, { roughness: 0.48, metalness: 0.3, bumpMap: armorBump });
    const scarfMat = stdMat(0xd92638, {
      emissive: 0x450810,
      roughness: 0.44,
      side: THREE.DoubleSide,
    });
    const goldMat = stdMat(0xffce45, { metalness: 0.88, roughness: 0.18 });

    const { legL, legR } = makeArmoredLegs(0x2e231c, 0x3b4861, 0.2, 0.96);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(makeHeroicTorsoGeo(0.95), tunicMat);
    torso.position.y = 0.46;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 16), stdMat(0x6b4124));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.62;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.09), goldMat);
    buckle.position.set(0, 0.62, 0.34);
    bodyPivot.add(torso, belt, buckle);

    // Sculpted Crimson Scarf Collar & Billowing Tattered Cape
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.12, 10, 18), scarfMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.2;
    bodyPivot.add(collar);

    const cape = makeBillowingCapeMesh(0.74, 0.95, scarfMat);
    cape.position.set(0, 0.82, -0.32);
    cape.rotation.x = 0.24;
    bodyPivot.add(cape);
    ud.cape = cape;

    // Goblin Head + Sculpted Hood + Swept Pointed Ears
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), skinMat);
    head.position.y = 1.48;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 7), skinMat);
    nose.rotation.x = Math.PI / 2.2;
    nose.position.set(0, 1.45, 0.38);
    bodyPivot.add(head, nose);

    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.41, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hoodMat
    );
    hood.position.set(0, 1.52, -0.04);
    const hoodPeak = new THREE.Mesh(makeCurvedHornGeo(0.54, 0.22, 0, -0.45), hoodMat);
    hoodPeak.position.set(0, 1.56, -0.14);
    bodyPivot.add(hood, hoodPeak);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(makeCurvedHornGeo(0.48, 0.1, side * 0.45, -0.1), skinMat);
      ear.position.set(side * 0.28, 1.48, 0.02);
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        stdMat(0xffe14d, { emissive: 0xffaa00, emissiveIntensity: 2.5 })
      );
      eye.position.set(side * 0.14, 1.5, 0.31);
      bodyPivot.add(ear, eye);
    });

    // Leather Crossed Bandolier Harness & Shoulder Guards
    const leatherMat = stdMat(0x5c361d, { roughness: 0.62 });
    const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.44), leatherMat);
    strap1.position.set(0, 0.96, 0.04);
    strap1.rotation.z = 0.56;
    const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.44), leatherMat);
    strap2.position.set(0, 0.96, 0.04);
    strap2.rotation.z = -0.56;
    bodyPivot.add(strap1, strap2);

    // Twin Beveled Glowing Cyan Rune Daggers angled in Fierce Rogue Combat Stance!
    const steelHiltMat = stdMat(0x3a4a63, { metalness: 0.85, roughness: 0.25 });
    const bladeMat = stdMat(0x8af3ff, {
      metalness: 0.88,
      roughness: 0.14,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.45,
    });
    const daggerGeo = makeBeveledBladeGeo(0.76, 0.16);
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, 1.0, 0.1);
    weaponPivot.userData.baseRotX = -0.18;
    weaponPivot.rotation.x = -0.18;
    [-1, 1].forEach((side) => {
      const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), hoodMat);
      shoulderPad.scale.set(1.15, 0.75, 1.1);
      shoulderPad.position.set(side * 0.42, 0.16, -0.02);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 6, 8), skinMat);
      arm.position.set(side * 0.44, -0.04, 0.14);
      arm.rotation.x = 0.82;
      arm.rotation.z = side * 0.22;
      const daggerGrp = new THREE.Group();
      daggerGrp.position.set(side * 0.48, -0.06, 0.34);
      daggerGrp.rotation.y = side * 0.38;
      daggerGrp.rotation.x = -0.26;
      const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), steelHiltMat);
      pommel.rotation.x = Math.PI / 2;
      pommel.position.z = -0.12;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.075), goldMat);
      const blade = new THREE.Mesh(daggerGeo, bladeMat);
      blade.position.z = 0.03;
      daggerGrp.add(pommel, guard, blade);
      weaponPivot.add(shoulderPad, arm, daggerGrp);
    });
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else if (vesselId === 'skeleton') {
    const boneMat = stdMat(0xebeef5, { roughness: 0.35 });
    const steelMat = stdMat(0x526987, { metalness: 0.85, roughness: 0.22, bumpMap: armorBump });
    const cyanGlow = stdMat(0x63f5ff, { emissive: 0x00d9ff, emissiveIntensity: 2.4, roughness: 0.12 });

    const { legL, legR } = makeArmoredLegs(0x3f5470, 0xdde5f0, 0.2, 1.0);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const kilt = new THREE.Mesh(makeRobeGeo(0.46, 0.42, 0.28), steelMat);
    kilt.position.y = 0.42;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.68, 8), boneMat);
    spine.position.y = 1.0;
    bodyPivot.add(kilt, spine);

    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.25 - r * 0.02, 0.048, 8, 14), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = 1.2 - r * 0.13;
      bodyPivot.add(rib);
    }

    [-1, 1].forEach((side) => {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        steelMat
      );
      p.position.set(side * 0.46, 1.28, 0);
      p.rotation.z = -side * 0.38;
      bodyPivot.add(p);
    });

    const cape = makeBillowingCapeMesh(0.7, 0.92, stdMat(0x1f3d6e, { side: THREE.DoubleSide }));
    cape.position.set(0, 0.88, -0.3);
    bodyPivot.add(cape);
    ud.cape = cape;

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), boneMat);
    skull.position.y = 1.56;
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      steelMat
    );
    helm.position.y = 1.6;
    const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.25, 0.08), steelMat);
    nasal.position.set(0, 1.56, 0.35);
    bodyPivot.add(skull, helm, nasal);

    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), cyanGlow);
      eye.position.set(side * 0.13, 1.55, 0.29);
      bodyPivot.add(eye);
    });

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.48, 1.06, 0.08);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.9, 8), stdMat(0x6b4e3b));
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.45;
    const tip = new THREE.Mesh(makeBeveledBladeGeo(0.78, 0.24), cyanGlow);
    tip.position.z = 1.24;
    weaponPivot.add(shaft, tip);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else if (vesselId === 'mimic') {
    const woodMat = stdMat(0x733c1b, { roughness: 0.48, bumpMap: armorBump, bumpScale: 0.05 });
    const voidMat = stdMat(0x140812, { roughness: 0.9 });
    const goldMat = stdMat(0xffcc3d, {
      metalness: 0.9,
      roughness: 0.18,
      emissive: 0x5c3b00,
      emissiveIntensity: 0.35,
    });
    const toothMat = stdMat(0xfff9eb, { roughness: 0.2 });

    const { legL, legR } = makeArmoredLegs(0xffc93c, 0x522911, 0.36, 0.72);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const baseBox = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.66, 0.96), woodMat);
    baseBox.position.y = 0.62;
    const innerVoid = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.82), voidMat);
    innerVoid.position.y = 0.88;
    bodyPivot.add(baseBox, innerVoid);

    [-0.44, 0, 0.44].forEach((bx) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.7, 1.02), goldMat);
      band.position.set(bx, 0.62, 0);
      bodyPivot.add(band);
    });

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.95, -0.44);
    lidPivot.rotation.x = -0.62;

    const lidArch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.49, 1.22, 16, 1, false, 0, Math.PI),
      woodMat
    );
    lidArch.rotation.z = Math.PI / 2;
    lidArch.rotation.x = -Math.PI / 2;
    lidArch.position.set(0, 0.16, 0.45);
    lidPivot.add(lidArch);

    for (let i = -3; i <= 3; i++) {
      const fangTop = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.25, 5), toothMat);
      fangTop.rotation.x = Math.PI;
      fangTop.position.set(i * 0.15, -0.05, 0.9);
      lidPivot.add(fangTop);

      const fangBot = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.23, 5), toothMat);
      fangBot.position.set(i * 0.15, 1.0, 0.44);
      bodyPivot.add(fangBot);
    }
    bodyPivot.add(lidPivot);
    ud.jaw = lidPivot;

    // Organic S-curved Tube Tongue!
    const tongueGeo = makeCurvedHornGeo(0.95, 0.13, 0.18, 0.78);
    const tongue = new THREE.Mesh(
      tongueGeo,
      stdMat(0xe62e4d, { emissive: 0x4d0715, roughness: 0.22 })
    );
    tongue.rotation.x = Math.PI / 2.2;
    tongue.position.set(0, 0.98, 0.35);
    bodyPivot.add(tongue);
    ud.cape = tongue;

    const eyeMat = stdMat(0xffe042, { emissive: 0xffae00, emissiveIntensity: 2.5 });
    [-0.24, 0.24].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
      eye.position.set(ex, 1.08, 0.22);
      bodyPivot.add(eye);
    });
  } else if (vesselId === 'hobgoblin') {
    const steelMat = stdMat(0x637a96, { metalness: 0.88, roughness: 0.22, bumpMap: armorBump });
    const darkIron = stdMat(0x36465c, { metalness: 0.8, roughness: 0.3 });
    const trimMat = stdMat(0xff9e38, {
      metalness: 0.84,
      roughness: 0.2,
      emissive: 0x6b2200,
      emissiveIntensity: 0.45,
    });

    const { legL, legR } = makeArmoredLegs(0x3a4d66, 0x526782, 0.24, 1.08);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(makeHeroicTorsoGeo(1.18), steelMat);
    torso.position.y = 0.52;
    bodyPivot.add(torso);

    [-1, 1].forEach((side) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 10), steelMat);
      p.position.set(side * 0.58, 1.32, 0);
      const horn = new THREE.Mesh(makeCurvedHornGeo(0.52, 0.095, side * 0.28, -0.1), stdMat(0xf0e4ce));
      horn.position.set(side * 0.3, 1.88, 0);
      bodyPivot.add(p, horn);
    });

    const helm = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.24, 8, 14), steelMat);
    helm.position.y = 1.7;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.24),
      stdMat(0xff6b2b, { emissive: 0xff4500, emissiveIntensity: 2.6 })
    );
    visor.position.set(0, 1.72, 0.3);
    bodyPivot.add(helm, visor);

    // Beveled Heraldic Kite Shield!
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.68, 1.04, 0.34);
    shieldGroup.rotation.y = 0.42;
    const kite = new THREE.Mesh(makeKiteShieldGeo(), darkIron);
    kite.rotation.y = Math.PI / 2;
    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), trimMat);
    boss.position.x = -0.1;
    shieldGroup.add(kite, boss);
    bodyPivot.add(shieldGroup);
    ud.armL = shieldGroup;

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.66, 1.1, 0.14);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.2, 8), darkIron);
    shaft.rotation.x = Math.PI / 2.6;
    shaft.position.z = 0.26;
    const maceHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.29, 0), trimMat);
    maceHead.position.set(0, 0.24, 0.68);
    weaponPivot.add(shaft, maceHead);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else if (vesselId === 'pyromancer') {
    const scaleMat = stdMat(0xd9381e, { roughness: 0.34, bumpMap: scaleBump, bumpScale: 0.06 });
    const robeMat = stdMat(0x3d1c38, { roughness: 0.5 });
    const goldMat = stdMat(0xf5b82e, { metalness: 0.88, roughness: 0.2 });
    const flameMat = stdMat(0xff9b21, { emissive: 0xff4d00, emissiveIntensity: 2.6, roughness: 0.12 });

    const { legL, legR } = makeArmoredLegs(0x8c2312, 0x33172f, 0.2, 0.98);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const robe = new THREE.Mesh(makeRobeGeo(1.18, 0.58, 0.3), robeMat);
    robe.position.y = 0.28;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 8, 16), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.32;
    const tail = new THREE.Mesh(makeCurvedHornGeo(1.15, 0.16, 0.18, -0.9), scaleMat);
    tail.position.set(0, 0.56, -0.22);
    bodyPivot.add(robe, collar, tail);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), scaleMat);
    skull.position.set(0, 1.56, -0.02);
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.26, 6, 10), scaleMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.49, 0.28);
    bodyPivot.add(skull, snout);

    for (let s = 0; s < 3; s++) {
      const crest = new THREE.Mesh(makeCurvedHornGeo(0.38, 0.075, 0, -0.28), flameMat);
      crest.position.set(0, 1.8 - s * 0.12, -0.02 - s * 0.14);
      bodyPivot.add(crest);
    }

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.54, 1.06, 0.16);
    const staff = new THREE.Mesh(
      makeCurvedHornGeo(1.82, 0.055, 0.12, 0.1),
      stdMat(0x5c341d, { roughness: 0.55 })
    );
    staff.position.y = -0.82;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 18), goldMat);
    ring.position.set(0.12, 1.0, 0.1);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), flameMat);
    orb.position.set(0.12, 1.0, 0.1);
    weaponPivot.add(staff, ring, orb);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
    ud.orbs = orb;
  } else if (vesselId === 'dragonkin') {
    const armorMat = stdMat(0x415673, { metalness: 0.86, roughness: 0.22, bumpMap: armorBump });
    const scaleMat = stdMat(0xd4381c, { roughness: 0.32, bumpMap: scaleBump, bumpScale: 0.06 });
    const goldMat = stdMat(0xffc93c, {
      metalness: 0.9,
      roughness: 0.16,
      emissive: 0x733a00,
      emissiveIntensity: 0.4,
    });
    const runeBladeMat = stdMat(0xff9e1f, {
      emissive: 0xff5100,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    });
    const capeMat = stdMat(0xc81e32, {
      emissive: 0x3b060d,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });

    const { legL, legR } = makeArmoredLegs(0x2c3c54, 0x475c7a, 0.24, 1.08);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(makeHeroicTorsoGeo(1.15), armorMat);
    torso.position.y = 0.52;
    const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), runeBladeMat);
    chestGem.position.set(0, 1.08, 0.42);
    const tail = new THREE.Mesh(makeCurvedHornGeo(1.3, 0.18, 0.24, -1.05), scaleMat);
    tail.position.set(0, 0.62, -0.25);
    bodyPivot.add(torso, chestGem, tail);

    const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 10, 18), capeMat);
    scarfCollar.rotation.x = Math.PI / 2;
    scarfCollar.position.y = 1.4;
    bodyPivot.add(scarfCollar);

    // Sculpted Angular Dragonkin Head (Snout, Brow Crest, Armored Cheek Guards, Slit Eyes!)
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 1), scaleMat);
    skull.scale.set(0.95, 0.92, 1.12);
    skull.position.set(0, 1.66, -0.02);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.42), scaleMat);
    snout.position.set(0, 1.58, 0.28);
    const snoutBridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.44), goldMat);
    snoutBridge.position.set(0, 1.7, 0.25);
    const browPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.34), armorMat);
    browPlate.position.set(0, 1.82, 0.1);
    browPlate.rotation.x = 0.22;
    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.36), stdMat(0xf5c878, { roughness: 0.4 }));
    jawPlate.position.set(0, 1.46, 0.26);
    const beltGold = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.07, 8, 16), goldMat);
    beltGold.rotation.x = Math.PI / 2;
    beltGold.position.y = 0.68;
    bodyPivot.add(skull, snout, snoutBridge, browPlate, jawPlate, beltGold);

    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(makeCurvedHornGeo(0.78, 0.1, side * 0.32, -0.52), runeBladeMat);
      horn.position.set(side * 0.19, 1.86, -0.06);
      const cheekSpike = new THREE.Mesh(makeCurvedHornGeo(0.34, 0.055, side * 0.22, -0.18), goldMat);
      cheekSpike.position.set(side * 0.28, 1.56, 0.04);
      const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.31, 1), armorMat);
      p.scale.set(1.15, 0.82, 1.05);
      p.position.set(side * 0.56, 1.32, 0);
      const pTrim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 6, 12), goldMat);
      pTrim.position.set(side * 0.58, 1.3, 0);
      pTrim.rotation.y = Math.PI / 2;
      const eye = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.065, 0.08),
        stdMat(0xfff066, { emissive: 0xffae00, emissiveIntensity: 2.8 })
      );
      eye.position.set(side * 0.18, 1.7, 0.32);
      eye.rotation.z = -side * 0.24;
      bodyPivot.add(horn, cheekSpike, p, pTrim, eye);
    });

    // Scalloped Bat-Webbed Dragon Wings!
    const wingGeo = makeScallopedWingGeo(1.15, 0.85);
    const wingMat = stdMat(0x9e2116, { emissive: 0x3b0804, roughness: 0.4 });
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.scale.x = -1;
    wingL.position.set(-0.28, 1.32, -0.34);
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.set(0.28, 1.32, -0.34);
    bodyPivot.add(wingL, wingR);
    ud.wingL = wingL;
    ud.wingR = wingR;

    const cape = makeBillowingCapeMesh(0.84, 1.05, capeMat);
    cape.position.set(0, 0.94, -0.38);
    bodyPivot.add(cape);
    ud.cape = cape;

    // Beveled Blazing Rune Greatsword held upright diagonally in Heroic Knight Stance!
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.58, 1.04, 0.2);
    weaponPivot.userData.baseRotX = -0.78;
    weaponPivot.userData.baseRotY = 0.26;
    weaponPivot.rotation.set(-0.78, 0.26, -0.2);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), armorMat);
    hilt.rotation.x = Math.PI / 2;
    hilt.position.set(0, 0, -0.02);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.16), goldMat);
    guard.position.set(0, 0, 0.2);
    const swordCore = new THREE.Mesh(makeBeveledBladeGeo(1.62, 0.34), armorMat);
    swordCore.position.set(0, 0, 0.22);
    const swordEdge = new THREE.Mesh(makeBeveledBladeGeo(1.74, 0.22), runeBladeMat);
    swordEdge.position.set(0, 0.02, 0.24);
    weaponPivot.add(hilt, guard, swordCore, swordEdge);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else {
    // archlich
    const robeMat = stdMat(0x2d1854, { roughness: 0.45 });
    const mantleMat = stdMat(0x46267d, { roughness: 0.38, bumpMap: armorBump });
    const goldMat = stdMat(0xf5c847, { metalness: 0.9, roughness: 0.16 });
    const necroGlow = stdMat(0xd896ff, {
      emissive: 0xa855f7,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    });

    const robe = new THREE.Mesh(makeRobeGeo(1.42, 0.64, 0.3), robeMat);
    robe.position.y = 0.24;
    const mantle = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.14, 10, 18), mantleMat);
    mantle.rotation.x = Math.PI / 2;
    mantle.position.y = 1.46;
    bodyPivot.add(robe, mantle);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 14), stdMat(0xedf2f7));
    skull.position.y = 1.76;
    const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.33, 0.18, 12), goldMat);
    crownBand.position.y = 1.98;
    bodyPivot.add(skull, crownBand);

    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 5), goldMat);
      spire.position.set(Math.sin(ang) * 0.31, 2.18, Math.cos(ang) * 0.31);
      bodyPivot.add(spire);
    }

    [-0.13, 0.13].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), necroGlow);
      eye.position.set(ex, 1.77, 0.29);
      bodyPivot.add(eye);
    });

    const orbsGroup = new THREE.Group();
    orbsGroup.position.y = 1.32;
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI * 2) / 4;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), necroGlow);
      orb.position.set(Math.cos(ang) * 0.86, (i % 2) * 0.16, Math.sin(ang) * 0.86);
      orbsGroup.add(orb);
    }
    bodyPivot.add(orbsGroup);
    ud.orbs = orbsGroup;

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.6, 1.12, 0.14);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 1.95, 8), goldMat);
    const scytheBlade = new THREE.Mesh(makeBeveledBladeGeo(0.95, 0.24), necroGlow);
    scytheBlade.rotation.y = Math.PI / 2;
    scytheBlade.position.set(0, 0.92, 0);
    weaponPivot.add(staff, scytheBlade);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  }

  if (inheritedSkillId) {
    const donor = Object.values(VESSELS).find((v) => v.inheritedSkill.id === inheritedSkillId);
    if (donor && donor.id !== vesselId) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.74, 0.036, 8, 28),
        stdMat(donor.tint, { emissive: donor.tint, emissiveIntensity: 1.8, roughness: 0.15 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.14;
      group.add(halo);
    }
  }

  ud.hitFlashMats = enableShadows(group);
  group.userData = ud;
  return group;
}

export type EnemyKind =
  | 'orc_brute'
  | 'cultist'
  | 'bone_archer'
  | 'shadow_stalker'
  | 'magma_golem'
  | 'ally_skeleton';

export function buildEnemyMesh(kind: EnemyKind): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, kind === 'magma_golem' ? 1.2 : 0.84);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);
  const ud: AnimatedRigUserData = { body: bodyPivot };
  const armorBump = getArmorPlateBumpMap();

  if (kind === 'ally_skeleton') {
    const glowMat = stdMat(0x52f2ff, {
      emissive: 0x00c8ff,
      emissiveIntensity: 1.9,
      transparent: true,
      opacity: 0.88,
    });
    const { legL, legR } = makeArmoredLegs(0x0ea5e9, 0x38bdf8, 0.18, 0.92);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(makeHeroicTorsoGeo(0.9), glowMat);
    torso.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), glowMat);
    head.position.y = 1.42;
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.42, 0.94, 0.18);
    const sword = new THREE.Mesh(makeBeveledBladeGeo(1.05, 0.2), glowMat);
    weaponPivot.add(sword);
    bodyPivot.add(torso, head, weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else if (kind === 'orc_brute') {
    const skin = stdMat(0x5ca341, { roughness: 0.45 });
    const steel = stdMat(0x637894, { metalness: 0.85, roughness: 0.24, bumpMap: armorBump });
    const leather = stdMat(0x6b3d20, { roughness: 0.58 });

    const { legL, legR } = makeArmoredLegs(0x452716, 0x5c361e, 0.25, 1.08);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(makeHeroicTorsoGeo(1.22), skin);
    torso.position.y = 0.52;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 8, 16), leather);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.68;
    // Crossed Battle-Worn Leather Harness & Iron Skull Buckle!
    const strapA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.84, 0.64), leather);
    strapA.position.set(0, 1.04, 0.02);
    strapA.rotation.z = 0.58;
    const strapB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.84, 0.64), leather);
    strapB.position.set(0, 1.04, 0.02);
    strapB.rotation.z = -0.58;
    const chestPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), steel);
    chestPlate.scale.set(1.2, 1.0, 0.5);
    chestPlate.position.set(0, 1.05, 0.34);
    bodyPivot.add(torso, belt, strapA, strapB, chestPlate);

    [-1, 1].forEach((side) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), steel);
      p.position.set(side * 0.58, 1.28, 0);
      const horn = new THREE.Mesh(makeCurvedHornGeo(0.42, 0.08, side * 0.25, -0.05), stdMat(0xf5ebd6));
      horn.position.set(side * 0.25, 1.84, 0);
      const tusk = new THREE.Mesh(makeCurvedHornGeo(0.24, 0.045, side * 0.06, 0.14), stdMat(0xfffbeb));
      tusk.position.set(side * 0.14, 1.46, 0.24);
      bodyPivot.add(p, horn, tusk);
    });

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), skin);
    head.position.y = 1.62;
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      steel
    );
    helm.position.y = 1.68;
    const eyes = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.075, 0.1),
      stdMat(0xff3b30, { emissive: 0xff1e00, emissiveIntensity: 2.3 })
    );
    eyes.position.set(0, 1.62, 0.26);
    bodyPivot.add(head, helm, eyes);

    // Beveled Double-Crescent Steel Battle-Axe!
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.62, 1.05, 0.14);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.25, 8), leather);
    handle.rotation.x = Math.PI / 2.5;
    handle.position.z = 0.3;
    const axeHead = new THREE.Mesh(makeDoubleAxeGeo(), steel);
    axeHead.position.set(0, 0.25, 0.72);
    weaponPivot.add(handle, axeHead);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else if (kind === 'cultist') {
    const robe = stdMat(0x521d61, { roughness: 0.48 });
    const gold = stdMat(0xf0be3e, { metalness: 0.88, roughness: 0.2 });
    const glow = stdMat(0xf472b6, { emissive: 0xe879f9, emissiveIntensity: 2.5 });

    const skirt = new THREE.Mesh(makeRobeGeo(1.24, 0.58, 0.28), robe);
    skirt.position.y = 0.06;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 8, 16), gold);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.26;
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.68, 12), robe);
    hood.position.y = 1.62;
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), gold);
    mask.scale.set(0.9, 1.15, 0.7);
    mask.position.set(0, 1.5, 0.2);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.16), glow);
    eyes.position.set(0, 1.52, 0.26);
    bodyPivot.add(skirt, collar, hood, mask, eyes);

    [-1, 1].forEach((side) => {
      const mHorn = new THREE.Mesh(makeCurvedHornGeo(0.36, 0.055, side * 0.2, -0.1), gold);
      mHorn.position.set(side * 0.15, 1.72, 0.16);
      bodyPivot.add(mHorn);
    });

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.46, 0.98, 0.18);
    const staff = new THREE.Mesh(makeCurvedHornGeo(1.55, 0.045, 0.1, 0.08), gold);
    staff.position.y = -0.7;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), glow);
    orb.position.set(0.1, 0.88, 0.08);
    weaponPivot.add(staff, orb);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
    ud.orbs = orb;
  } else if (kind === 'bone_archer') {
    const bone = stdMat(0xe8edf5, { roughness: 0.36 });
    const steel = stdMat(0x566c8a, { metalness: 0.82, roughness: 0.24, bumpMap: armorBump });
    const sash = stdMat(0xc92638, { roughness: 0.5, side: THREE.DoubleSide });
    const redGlow = stdMat(0xff5252, { emissive: 0xff1e1e, emissiveIntensity: 2.4 });

    const { legL, legR } = makeArmoredLegs(0x3f536e, 0xdce4ee, 0.18, 0.96);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const kilt = new THREE.Mesh(makeRobeGeo(0.42, 0.38, 0.26), sash);
    kilt.position.y = 0.4;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.58, 8), bone);
    spine.position.y = 0.96;
    bodyPivot.add(kilt, spine);

    for (let r = 0; r < 2; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - r * 0.02, 0.042, 8, 12), bone);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = 1.12 - r * 0.14;
      bodyPivot.add(rib);
    }

    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.58, 8), stdMat(0x6e4020));
    quiver.position.set(-0.2, 1.1, -0.26);
    quiver.rotation.z = -0.32;
    bodyPivot.add(quiver);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), bone);
    skull.position.y = 1.48;
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.3, 14), steel);
    helm.position.y = 1.68;
    bodyPivot.add(skull, helm);

    [-0.11, 0.11].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), redGlow);
      eye.position.set(ex, 1.48, 0.25);
      bodyPivot.add(eye);
    });

    // Curved Recurve War-Bow + Blazing Arrow!
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, 1.04, 0.38);
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.58, -0.14),
      new THREE.Vector3(0, 0.26, 0.14),
      new THREE.Vector3(0, 0, 0.18),
      new THREE.Vector3(0, -0.26, 0.14),
      new THREE.Vector3(0, -0.58, -0.14),
    ]);
    const bowMesh = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 14, 0.042, 7, false), stdMat(0x8a5228));
    const arrowTip = new THREE.Mesh(makeBeveledBladeGeo(0.55, 0.14), redGlow);
    arrowTip.position.z = 0.22;
    weaponPivot.add(bowMesh, arrowTip);
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else if (kind === 'shadow_stalker') {
    // High-contrast Indigo-Steel Shinobi + Bone-White Horned Oni Mask + Crimson Scarf + Twin Neon Katars!
    const shinobiSteel = stdMat(0x405075, {
      metalness: 0.72,
      roughness: 0.28,
      bumpMap: armorBump,
    });
    const oniMaskMat = stdMat(0xf5ece0, { roughness: 0.32 });
    const edge = stdMat(0xff3370, { emissive: 0xff0055, emissiveIntensity: 2.5 });
    const scarfMat = stdMat(0xd92638, {
      emissive: 0x450810,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });

    const { legL, legR } = makeArmoredLegs(0x28334d, 0x3a496e, 0.2, 0.98);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(makeHeroicTorsoGeo(0.95), shinobiSteel);
    torso.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), shinobiSteel);
    head.position.y = 1.46;
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), oniMaskMat);
    mask.scale.set(0.92, 1.05, 0.65);
    mask.position.set(0, 1.45, 0.18);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.16), edge);
    visor.position.set(0, 1.48, 0.26);
    bodyPivot.add(torso, head, mask, visor);

    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(makeCurvedHornGeo(0.34, 0.055, side * 0.16, 0.12), edge);
      horn.position.set(side * 0.15, 1.66, 0.12);
      bodyPivot.add(horn);
    });

    const cape = makeBillowingCapeMesh(0.58, 0.85, scarfMat);
    cape.position.set(0, 0.92, -0.3);
    bodyPivot.add(cape);
    ud.cape = cape;

    const katarGeo = makeBeveledBladeGeo(0.92, 0.17);
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, 0.96, 0.14);
    [-0.46, 0.46].forEach((bx) => {
      const katar = new THREE.Mesh(katarGeo, edge);
      katar.position.set(bx, 0, 0.16);
      weaponPivot.add(katar);
    });
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  } else {
    // magma_golem — sculpted volcanic basalt titan with blazing molten core & orbiting embers!
    const rock = stdMat(0x473e42, { roughness: 0.68, metalness: 0.25, bumpMap: armorBump, bumpScale: 0.09 });
    const lava = stdMat(0xff7714, { emissive: 0xff4500, emissiveIntensity: 2.8, roughness: 0.15 });

    const { legL, legR } = makeArmoredLegs(0x3b3336, 0x52464a, 0.38, 1.25);
    bodyPivot.add(legL, legR);
    ud.legL = legL;
    ud.legR = legR;

    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1), rock);
    torso.scale.set(1.12, 1.0, 0.88);
    torso.position.y = 1.26;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 1), lava);
    core.position.set(0, 1.26, 0.44);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), rock);
    head.position.set(0, 2.04, 0.12);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.18), lava);
    eyes.position.set(0, 2.04, 0.38);
    bodyPivot.add(torso, core, head, eyes);

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, 1.28, 0);
    [-0.96, 0.96].forEach((ax) => {
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), rock);
      pauldron.position.set(ax * 0.9, 0.38, 0);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.56, 6, 8), rock);
      arm.position.set(ax, -0.18, 0.18);
      const fistGlow = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), lava);
      fistGlow.position.set(ax, -0.58, 0.2);
      weaponPivot.add(pauldron, arm, fistGlow);
    });
    bodyPivot.add(weaponPivot);
    ud.weaponPivot = weaponPivot;
  }

  ud.hitFlashMats = enableShadows(group);
  group.userData = ud;
  return group;
}

export function buildDragonBossMesh(floor: number): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, 2.7);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);
  const ud: AnimatedRigUserData = { body: bodyPivot };
  const scaleBump = getDragonScaleBumpMap();

  const palette =
    floor >= 3
      ? { scale: 0x3b2266, belly: 0xd896ff, glow: 0xe879f9 }
      : floor === 2
        ? { scale: 0x1e528f, belly: 0x4de6ff, glow: 0x00e5ff }
        : { scale: 0xa62119, belly: 0xffb338, glow: 0xff5900 };

  const scaleMat = stdMat(palette.scale, {
    roughness: 0.3,
    metalness: 0.36,
    bumpMap: scaleBump,
    bumpScale: 0.1,
  });
  const bellyMat = stdMat(palette.belly, { roughness: 0.26, metalness: 0.56 });
  const glowMat = stdMat(palette.glow, {
    emissive: palette.glow,
    emissiveIntensity: 2.9,
    roughness: 0.14,
  });
  const hornMat = stdMat(0xfef3c7, { roughness: 0.24, metalness: 0.32 });

  const legCoords: [number, number][] = [
    [-1.18, 0.95],
    [1.18, 0.95],
    [-1.12, -1.05],
    [1.12, -1.05],
  ];
  legCoords.forEach(([lx, lz], idx) => {
    const leg = new THREE.Group();
    leg.position.set(lx, 1.18, lz);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.72, 6, 10), scaleMat);
    limb.position.y = -0.45;
    const clawFoot = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.26, 0.84), hornMat);
    clawFoot.position.set(0, -1.0, 0.18);
    leg.add(limb, clawFoot);
    bodyPivot.add(leg);
    if (idx === 0) ud.legL = leg;
    if (idx === 1) ud.legR = leg;
  });

  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.52, 22, 18), scaleMat);
  chest.scale.set(1.06, 0.92, 1.46);
  chest.position.set(0, 1.64, 0);
  const underbelly = new THREE.Mesh(new THREE.SphereGeometry(1.24, 18, 14), bellyMat);
  underbelly.scale.set(0.88, 0.82, 1.32);
  underbelly.position.set(0, 1.42, 0.24);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1), glowMat);
  core.position.set(0, 1.64, 1.36);
  bodyPivot.add(chest, underbelly, core);

  // S-Curved Sculpted Dragon Neck!
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.8, 0.8),
    new THREE.Vector3(0, 2.5, 1.35),
    new THREE.Vector3(0, 3.25, 1.75),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.56, 10, false), scaleMat);
  bodyPivot.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 12), scaleMat);
  skull.scale.set(0.95, 0.78, 1.15);
  skull.position.set(0, 3.36, 1.88);
  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.65, 8, 12), scaleMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 3.22, 2.62);
  const maw = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 1.15), glowMat);
  maw.position.set(0, 2.9, 2.38);
  maw.rotation.x = 0.18;
  bodyPivot.add(skull, snout, maw);
  ud.jaw = maw;

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), glowMat);
    eye.position.set(side * 0.48, 3.46, 2.26);
    const mainHorn = new THREE.Mesh(
      makeCurvedHornGeo(1.75, 0.22, side * 0.65, -0.95),
      hornMat
    );
    mainHorn.position.set(side * 0.36, 3.65, 1.62);
    const subHorn = new THREE.Mesh(
      makeCurvedHornGeo(1.05, 0.14, side * 0.72, -0.45),
      hornMat
    );
    subHorn.position.set(side * 0.44, 3.32, 1.68);
    bodyPivot.add(eye, mainHorn, subHorn);
  });

  // Colossal Scalloped Bat-Webbed Dragon Wings!
  const bossWingGeo = makeScallopedWingGeo(3.6, 2.35);
  const wingL = new THREE.Group();
  wingL.position.set(-1.05, 2.3, 0.05);
  const wMeshL = new THREE.Mesh(bossWingGeo, bellyMat);
  wMeshL.scale.x = -1;
  wingL.add(wMeshL);

  const wingR = new THREE.Group();
  wingR.position.set(1.05, 2.3, 0.05);
  const wMeshR = new THREE.Mesh(bossWingGeo, bellyMat);
  wingR.add(wMeshR);
  bodyPivot.add(wingL, wingR);
  ud.wingL = wingL;
  ud.wingR = wingR;

  // Sweeping S-Curved Spiked Dragon Tail
  const tail = new THREE.Mesh(makeCurvedHornGeo(3.4, 0.46, 0.65, -2.8), scaleMat);
  tail.position.set(0, 1.35, -1.25);
  bodyPivot.add(tail);

  for (let i = 0; i < 5; i++) {
    const spine = new THREE.Mesh(new THREE.OctahedronGeometry(0.26 - i * 0.02, 0), glowMat);
    spine.scale.set(0.6, 1.65, 0.9);
    spine.position.set(0, 2.4 - i * 0.22, 0.45 - i * 0.65);
    bodyPivot.add(spine);
  }

  ud.hitFlashMats = enableShadows(group);
  group.userData = ud;
  return group;
}

export class VesselTurntable3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rootGroup: THREE.Group;
  private ringMat: THREE.MeshBasicMaterial;
  private rimLight: THREE.PointLight;
  private resizeObs?: ResizeObserver;
  private rafId = 0;
  private dragging = false;
  private lastX = 0;
  private targetRotY = 0.28;
  private clock = new THREE.Clock();

  constructor(private container: HTMLElement) {
    this.scene = new THREE.Scene();
    const w = Math.max(160, container.clientWidth);
    const h = Math.max(130, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 50);
    this.camera.position.set(0, 2.25, 5.15);
    this.camera.lookAt(0, 1.06, 0);

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.scene.environment = createDungeonEnvironmentMap(this.renderer);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xb8e2ff, 0x162438, 1.7);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff1c9, 2.45);
    dir.position.set(3.5, 6.5, 4.5);
    dir.castShadow = true;
    this.scene.add(dir);

    this.rimLight = new THREE.PointLight(0x38e2f6, 3.4, 12);
    this.rimLight.position.set(-2.8, 2.6, -2.4);
    this.scene.add(this.rimLight);

    const warmRim = new THREE.PointLight(0xff9f1c, 2.5, 10);
    warmRim.position.set(2.8, 1.8, -1.8);
    this.scene.add(warmRim);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.42, 0.24, 32),
      stdMat(0x1f3450, {
        metalness: 0.76,
        roughness: 0.24,
        bumpMap: getArmorPlateBumpMap(),
      })
    );
    pedestal.position.y = -0.12;
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x44ddff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.16, 36), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    const dom = this.renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.cursor = 'grab';

    dom.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(container);
    }

    this.animate();
  }

  private onDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastX = e.clientX;
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private onMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.targetRotY += dx * 0.016;
  };

  private onUp = () => {
    this.dragging = false;
    this.renderer.domElement.style.cursor = 'grab';
  };

  public setVessel(vesselId: VesselId, inheritedSkillId?: string | null): void {
    while (this.rootGroup.children.length > 0) {
      this.rootGroup.remove(this.rootGroup.children[0]);
    }
    const tint = VESSELS[vesselId].tint;
    this.ringMat.color.set(tint);
    this.rimLight.color.set(tint);
    const mesh = buildVesselMesh(vesselId, inheritedSkillId);
    this.rootGroup.add(mesh);
  }

  public resize(): void {
    if (!this.container) return;
    const w = Math.max(140, this.container.clientWidth);
    const h = Math.max(120, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();
    if (!this.dragging) {
      this.targetRotY += 0.008;
    }
    this.rootGroup.rotation.y += (this.targetRotY - this.rootGroup.rotation.y) * 0.16;

    const child = this.rootGroup.children[0];
    if (child) {
      animateRigLimbs(child, t, false, 0, false);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObs?.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.renderer.dispose();
  }
}
