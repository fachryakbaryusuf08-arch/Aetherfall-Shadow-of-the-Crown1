import * as THREE from 'three';
import { CLASS_DEFINITIONS, RARITY_COLORS } from '../data/gameData';
import { markSharedAsset } from './disposeUtils';
import { createCrownEmblemTexture, createPbrTextureSet, getSoftGlowParticleTexture } from './textures';
import type { ClassType, Rarity } from '../types/game';

export interface HeroRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  cape: THREE.Group;
  capeMesh: THREE.Mesh;
  capeRestZ?: Float32Array;
  weaponGroup: THREE.Group;
  classAuraRing: THREE.Mesh;
  auraRing: THREE.Mesh | null;
  weaponLight: THREE.PointLight | null;
  shieldDome: THREE.Mesh;
  buffRing: THREE.Mesh;
  rarityParticles: THREE.Points | null;
  classType: ClassType;
  rarity: Rarity;
  lastStrideSign: number;
}

let cachedMetalTex: ReturnType<typeof createPbrTextureSet> | null = null;
let cachedClothTex: ReturnType<typeof createPbrTextureSet> | null = null;
let cachedBarkTex: ReturnType<typeof createPbrTextureSet> | null = null;
let cachedStoneTex: ReturnType<typeof createPbrTextureSet> | null = null;
let cachedLavaArmorTex: ReturnType<typeof createPbrTextureSet> | null = null;
let cachedCrownTex: THREE.CanvasTexture | null = null;

function markPbrShared(set: ReturnType<typeof createPbrTextureSet>) {
  markSharedAsset(set.map);
  markSharedAsset(set.bumpMap);
  markSharedAsset(set.roughnessMap);
  if (set.emissiveMap) markSharedAsset(set.emissiveMap);
  return set;
}

function getSharedMaterialTextures() {
  if (!cachedMetalTex) {
    cachedMetalTex = markPbrShared(createPbrTextureSet('#8b95a5', '#d1d5db', 'metal', 4, 2));
  }
  if (!cachedClothTex) {
    cachedClothTex = markPbrShared(createPbrTextureSet('#334155', '#1e293b', 'cloth', 4, 2));
  }
  if (!cachedBarkTex) {
    cachedBarkTex = markPbrShared(createPbrTextureSet('#4a3525', '#2b1d12', 'bark', 4, 2));
  }
  if (!cachedStoneTex) {
    cachedStoneTex = markPbrShared(createPbrTextureSet('#475569', '#1e293b', 'cobble', 4, 2));
  }
  if (!cachedLavaArmorTex) {
    cachedLavaArmorTex = markPbrShared(createPbrTextureSet('#101118', '#ef4444', 'lavaArmor', 4, 2));
  }
  if (!cachedCrownTex) {
    cachedCrownTex = markSharedAsset(createCrownEmblemTexture());
  }
  return {
    metal: cachedMetalTex,
    cloth: cachedClothTex,
    bark: cachedBarkTex,
    stone: cachedStoneTex,
    lavaArmor: cachedLavaArmorTex,
    crownTex: cachedCrownTex,
  };
}

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.Material>();

function getCachedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  let geo = sharedGeoCache.get(key) as T | undefined;
  if (!geo) {
    geo = markSharedAsset(factory());
    sharedGeoCache.set(key, geo);
  }
  return geo;
}

function getCachedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  let mat = sharedMatCache.get(key) as T | undefined;
  if (!mat) {
    mat = markSharedAsset(factory());
    sharedMatCache.set(key, mat);
  }
  return mat;
}

function createSculptedSwordGeometry(length: number, width: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width * 0.5, length * 0.08);
  shape.lineTo(width * 0.42, length * 0.78);
  shape.lineTo(0, length);
  shape.lineTo(-width * 0.42, length * 0.78);
  shape.lineTo(-width * 0.5, length * 0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();
  geo.translate(0, length * 0.48, 0);
  return geo;
}

function createKiteShieldGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.42);
  shape.quadraticCurveTo(0.28, 0.42, 0.34, 0.24);
  shape.quadraticCurveTo(0.32, -0.18, 0, -0.52);
  shape.quadraticCurveTo(-0.32, -0.18, -0.34, 0.24);
  shape.quadraticCurveTo(-0.28, 0.42, 0, 0.42);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createPleatedCapeGeometry(width: number, height: number, tattered: boolean): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const normY = Math.max(0, Math.min(1, 0.5 - y / height)); // 0 at top, 1 at bottom hem
    // Flair wider toward bottom + organic vertical cloth folds
    const flare = 1 + normY * 0.38;
    pos.setX(i, x * flare);
    const foldZ = Math.sin((x / width) * Math.PI * 5) * (0.018 + normY * 0.045);
    const drapeCurve = -Math.pow(normY, 1.5) * 0.14;
    pos.setZ(i, foldZ + drapeCurve);
    if (tattered && normY > 0.78) {
      const jagged = Math.abs(Math.sin(x * 16)) * 0.14;
      pos.setY(i, y + jagged);
    }
  }
  geo.translate(0, -height * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function createScallopedWingGeometry(span: number, height: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(span * 0.45, height * 0.58, span, height * 0.32);
  shape.quadraticCurveTo(span * 0.78, -height * 0.18, span * 0.68, -height * 0.45);
  shape.quadraticCurveTo(span * 0.52, -height * 0.2, span * 0.36, -height * 0.55);
  shape.quadraticCurveTo(span * 0.22, -height * 0.25, 0, -height * 0.65);
  shape.closePath();

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
}

function createRoughRockGeometry(radius: number, detail = 1, seed = 1): THREE.IcosahedronGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.84 + 0.32 * Math.abs(Math.sin(x * 3.7 + y * 5.1 + z * 2.9 + seed));
    pos.setXYZ(i, x * n, y * n, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createHeroCharacterRig(
  classType: ClassType,
  weaponRarity: Rarity,
  shadowTex: THREE.Texture,
  enableLights = true
): HeroRig {
  const cls = CLASS_DEFINITIONS[classType];
  const rarityInfo = RARITY_COLORS[weaponRarity];
  const shared = getSharedMaterialTextures();

  const root = new THREE.Group();

  // Grounded contact shadow at y = 0
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const plateColor =
    classType === 'Paladin'
      ? 0xcbd5e1
      : classType === 'Shadowblade'
      ? 0x222229
      : classType === 'Arcanist'
      ? 0x1e3a8a
      : 0xf1f5f9;

  const trimColor =
    classType === 'Paladin'
      ? 0xd9a044
      : classType === 'Shadowblade'
      ? 0x9333ea
      : classType === 'Arcanist'
      ? 0x38bdf8
      : 0xfbbf24;

  const capeColor =
    classType === 'Paladin'
      ? 0x7f1d1d
      : classType === 'Shadowblade'
      ? 0x15151a
      : classType === 'Arcanist'
      ? 0x1e1b4b
      : 0x065f46;

  // PBR Steel Armor (metalness: 0.9, roughness: 0.2 + anisotropy & clearcoat sheen)
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: plateColor,
    metalness: classType === 'Arcanist' ? 0.36 : 0.9,
    roughness: classType === 'Arcanist' ? 0.48 : 0.2,
    clearcoat: classType === 'Arcanist' ? 0.18 : 0.46,
    clearcoatRoughness: 0.16,
    anisotropy: 0.72,
    envMapIntensity: 1.18,
    bumpMap: shared.metal.bumpMap,
    bumpScale: 0.02,
    roughnessMap: shared.metal.roughnessMap,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: trimColor,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.5,
    envMapIntensity: 1.25,
    bumpMap: shared.metal.bumpMap,
    bumpScale: 0.014,
  });

  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: 0x191c25,
    metalness: 0.18,
    roughness: 0.8,
    bumpMap: shared.cloth.bumpMap,
    bumpScale: 0.024,
  });

  const clothMat = new THREE.MeshPhysicalMaterial({
    color: capeColor,
    metalness: 0.04,
    roughness: 0.86,
    sheen: 0.65,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(trimColor),
    bumpMap: shared.cloth.bumpMap,
    bumpScale: 0.032,
    roughnessMap: shared.cloth.roughnessMap,
    side: THREE.DoubleSide,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad8b,
    metalness: 0.04,
    roughness: 0.58,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: cls.accentColor,
    emissive: new THREE.Color(cls.accentColor),
    emissiveIntensity: 0.95,
    metalness: 0.3,
    roughness: 0.18,
  });

  // Pelvis (root hip joint at realistic adult human height ~0.96m)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.96;
  root.add(pelvis);

  const pelvisArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.16, 14), darkUnderMat);
  pelvisArmor.scale.set(1.16, 1, 0.82);
  pelvisArmor.castShadow = true;
  pelvis.add(pelvisArmor);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.228, 0.075, 14), trimMat);
  belt.position.y = 0.06;
  belt.scale.set(1.16, 1, 0.84);
  pelvis.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), accentGlowMat);
  beltBuckle.position.set(0, 0.06, 0.195);
  beltBuckle.scale.set(0.95, 1.1, 0.5);
  pelvis.add(beltBuckle);

  // Curved armored tassets (Lathe/cylinder arcs instead of plain boxes)
  const tassetShape = new THREE.Shape();
  tassetShape.moveTo(-0.07, 0.11);
  tassetShape.lineTo(0.07, 0.11);
  tassetShape.lineTo(0.055, -0.12);
  tassetShape.lineTo(0, -0.16);
  tassetShape.lineTo(-0.055, -0.12);
  tassetShape.closePath();
  const tassetGeo = new THREE.ExtrudeGeometry(tassetShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  [-0.175, 0.175].forEach((tx) => {
    const tasset = new THREE.Mesh(tassetGeo, armorMat);
    tasset.position.set(tx, -0.05, 0.08);
    tasset.rotation.y = tx < 0 ? -0.35 : 0.35;
    tasset.rotation.z = tx < 0 ? 0.16 : -0.16;
    tasset.castShadow = true;
    pelvis.add(tasset);
  });

  // Torso (independent upper-body pivot for combat twist while running)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  pelvis.add(torso);

  // Sculpted Lathe breastplate torso profile
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.19, 0.02),
    new THREE.Vector2(0.21, 0.16),
    new THREE.Vector2(0.27, 0.38),
    new THREE.Vector2(0.24, 0.51),
    new THREE.Vector2(0.11, 0.54),
    new THREE.Vector2(0.0, 0.54),
  ];
  const chestShape = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 16), armorMat);
  chestShape.scale.set(1.18, 1, 0.78);
  chestShape.castShadow = true;
  torso.add(chestShape);

  // Engraved chest crest + silver/gold filigree rib
  const sternum = new THREE.Mesh(createSculptedSwordGeometry(0.32, 0.085), trimMat);
  sternum.position.set(0, 0.15, 0.2);
  torso.add(sternum);

  const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), accentGlowMat);
  chestGem.position.set(0, 0.34, 0.245);
  chestGem.scale.set(0.9, 1.35, 0.45);
  torso.add(chestGem);

  if (classType === 'Arcanist') {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.2, 0.24, 14, 1, true, Math.PI * 0.65, Math.PI * 1.7),
      clothMat
    );
    collar.position.set(0, 0.56, -0.04);
    torso.add(collar);
  }

  // Draped Pleated Cape attached to upper back with stored rest Z for dynamic wave animation
  const cape = new THREE.Group();
  cape.position.set(0, 0.49, -0.19);
  torso.add(cape);

  const capeGeo = createPleatedCapeGeometry(0.62, 1.12, classType === 'Shadowblade');
  const capePos = capeGeo.attributes.position as THREE.BufferAttribute;
  const capeRestZ = new Float32Array(capePos.count);
  for (let i = 0; i < capePos.count; i++) {
    capeRestZ[i] = capePos.getZ(i);
  }
  const capeMesh = new THREE.Mesh(capeGeo, clothMat);
  capeMesh.rotation.x = 0.12;
  capeMesh.castShadow = true;
  cape.add(capeMesh);

  // Neck + Head
  const neck = new THREE.Group();
  neck.position.y = 0.53;
  torso.add(neck);

  const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.11, 10), darkUnderMat);
  neckCyl.position.y = 0.04;
  neck.add(neckCyl);

  const head = new THREE.Group();
  head.position.y = 0.1;
  neck.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 14), skinMat);
  cranium.position.y = 0.14;
  cranium.scale.set(0.9, 1.08, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  if (classType === 'Paladin') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.168, 0.25, 14), armorMat);
    helm.position.y = 0.17;
    helm.castShadow = true;
    head.add(helm);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.055, 14, 1, false, -0.9, 1.8), trimMat);
    visor.position.set(0, 0.15, 0.015);
    head.add(visor);
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.28, 0.12),
      new THREE.Vector3(0, 0.39, 0.0),
      new THREE.Vector3(0, 0.34, -0.16),
    ]);
    const crest = new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 10, 0.028, 6, false), trimMat);
    head.add(crest);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), clothMat);
    plume.position.set(0, 0.36, -0.18);
    plume.rotation.x = -0.68;
    head.add(plume);
  } else if (classType === 'Shadowblade') {
    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.195, 0.36, 12), clothMat);
    cowl.position.set(0, 0.2, -0.03);
    cowl.rotation.x = -0.24;
    cowl.castShadow = true;
    head.add(cowl);
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.11, 12), darkUnderMat);
    mask.position.set(0, 0.09, 0.015);
    head.add(mask);
    [-0.05, 0.05].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018), accentGlowMat);
      eye.position.set(ex, 0.16, 0.135);
      head.add(eye);
    });
  } else if (classType === 'Arcanist') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.4, 12), clothMat);
    hood.position.set(0, 0.24, -0.02);
    hood.rotation.x = -0.18;
    head.add(hood);
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 8, 20), trimMat);
    circlet.rotation.x = Math.PI / 2 - 0.1;
    circlet.position.y = 0.21;
    head.add(circlet);
    const browGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), accentGlowMat);
    browGem.position.set(0, 0.22, 0.155);
    head.add(browGem);
  } else {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.024, 8, 20), trimMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.21;
    head.add(crown);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 28), accentGlowMat);
    halo.position.set(0, 0.34, -0.14);
    head.add(halo);
  }

  // Articulated Arms (Multi-Layered Engraved Pauldron + Upper Arm + Forearm + Gauntlet)
  const makeArticulatedArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 0.47, 0);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      armorMat
    );
    pauldron.position.set(side * 0.035, 0.025, 0);
    pauldron.rotation.z = -side * 0.36;
    pauldron.castShadow = true;
    arm.add(pauldron);

    // Second overlapping articulated lame & engraved trim crest
    const lowerLame = new THREE.Mesh(
      new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      armorMat
    );
    lowerLame.position.set(side * 0.055, -0.055, 0);
    lowerLame.rotation.z = -side * 0.46;
    arm.add(lowerLame);

    const pTrim = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.017, 6, 20, Math.PI), trimMat);
    pTrim.position.set(side * 0.035, 0.015, 0);
    pTrim.rotation.y = Math.PI / 2;
    arm.add(pTrim);

    const ridgeCrest = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.055, 0.22), trimMat);
    ridgeCrest.position.set(side * 0.04, 0.145, 0);
    ridgeCrest.rotation.z = -side * 0.3;
    arm.add(ridgeCrest);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.27, 10), darkUnderMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    arm.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.y = -0.28;
    arm.add(forearm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), trimMat);
    forearm.add(elbow);

    const vambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.054, 0.26, 12), armorMat);
    vambrace.position.y = -0.14;
    vambrace.castShadow = true;
    forearm.add(vambrace);

    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.11, 10), armorMat);
    gauntlet.position.y = -0.28;
    forearm.add(gauntlet);

    return { arm, forearm };
  };

  const { arm: leftArm, forearm: leftForearm } = makeArticulatedArm(-1);
  const { arm: rightArm, forearm: rightForearm } = makeArticulatedArm(1);
  torso.add(leftArm, rightArm);

  // Articulated Legs (Thigh + Cuisse + Knee + Greave + Boot)
  const makeArticulatedLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.135, -0.02, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.43, 12), darkUnderMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const cuisse = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.085, 0.24, 12), armorMat);
    cuisse.position.y = -0.19;
    leg.add(cuisse);

    const shin = new THREE.Group();
    shin.position.y = -0.44;
    leg.add(shin);

    const kneeGuard = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), trimMat);
    kneeGuard.position.set(0, 0, 0.045);
    kneeGuard.scale.set(1, 1.15, 0.7);
    shin.add(kneeGuard);

    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.062, 0.42, 12), armorMat);
    greave.position.y = -0.22;
    greave.castShadow = true;
    shin.add(greave);

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.082, 0.13, 10), darkUnderMat);
    boot.position.set(0, -0.44, 0.035);
    boot.scale.set(1.0, 0.85, 1.55);
    boot.castShadow = true;
    shin.add(boot);

    return { leg, shin };
  };

  const { leg: leftLeg, shin: leftShin } = makeArticulatedLeg(-1);
  const { leg: rightLeg, shin: rightShin } = makeArticulatedLeg(1);
  pelvis.add(leftLeg, rightLeg);

  // Sculpted Class Weapons & Offhands with Rarity Lighting
  const isGlowingRarity = weaponRarity === 'Epic' || weaponRarity === 'Legendary';
  const weaponBladeMat = new THREE.MeshPhysicalMaterial({
    color: weaponRarity === 'Common' ? 0xe2e8f0 : rarityInfo.hex,
    metalness: 0.9,
    roughness: 0.15,
    clearcoat: 0.5,
    bumpMap: shared.metal.bumpMap,
    bumpScale: 0.01,
    emissive: new THREE.Color(rarityInfo.hex),
    emissiveIntensity:
      weaponRarity === 'Legendary' ? 1.45 : weaponRarity === 'Epic' ? 0.8 : weaponRarity === 'Rare' ? 0.3 : 0.05,
  });

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.3, 0.04);
  weaponGroup.rotation.x = Math.PI / 2 - 0.15;
  rightForearm.add(weaponGroup);

  if (classType === 'Paladin') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 8), darkUnderMat);
    weaponGroup.add(hilt);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 6, 14, Math.PI), trimMat);
    guard.position.y = 0.22;
    guard.rotation.z = Math.PI;
    weaponGroup.add(guard);
    const blade = new THREE.Mesh(createSculptedSwordGeometry(1.14, 0.14), weaponBladeMat);
    blade.position.y = 0.15;
    blade.castShadow = true;
    weaponGroup.add(blade);
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.86, 0.036), trimMat);
    fuller.position.y = 0.64;
    weaponGroup.add(fuller);

    // Large Sculpted Heraldic Kite Shield with Embossed Royal Crown Emblem
    const shield = new THREE.Group();
    shield.position.set(-0.09, -0.18, 0.11);
    shield.rotation.y = -Math.PI / 2 + 0.28;
    shield.scale.setScalar(1.16);
    const shieldBody = new THREE.Mesh(createKiteShieldGeometry(), armorMat);
    shieldBody.castShadow = true;
    shield.add(shieldBody);
    const crestPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.44),
      new THREE.MeshStandardMaterial({
        map: shared.crownTex,
        metalness: 0.78,
        roughness: 0.26,
        emissive: new THREE.Color(0xc8a96e),
        emissiveIntensity: 0.22,
      })
    );
    crestPlate.position.set(0, 0.02, 0.043);
    shield.add(crestPlate);
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), weaponBladeMat);
    shieldBoss.position.set(0, -0.14, 0.055);
    shield.add(shieldBoss);
    const shieldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 6, 18), trimMat);
    shieldTrim.position.z = 0.044;
    shield.add(shieldTrim);
    leftForearm.add(shield);
  } else if (classType === 'Shadowblade') {
    const buildDagger = (parent: THREE.Group) => {
      const g = new THREE.Group();
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), darkUnderMat);
      g.add(hilt);
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6), trimMat);
      guard.rotation.z = Math.PI / 2;
      guard.position.y = 0.1;
      g.add(guard);
      const blade = new THREE.Mesh(createSculptedSwordGeometry(0.78, 0.09), weaponBladeMat);
      blade.position.y = 0.11;
      blade.castShadow = true;
      g.add(blade);
      parent.add(g);
      return g;
    };
    buildDagger(weaponGroup);
    const offhand = buildDagger(leftForearm);
    offhand.position.set(0, -0.3, 0.04);
    offhand.rotation.x = Math.PI / 2 - 0.15;
  } else if (classType === 'Arcanist') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 1.66, 10), darkUnderMat);
    shaft.position.y = 0.34;
    shaft.castShadow = true;
    weaponGroup.add(shaft);
    const cradle1 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 6, 18), trimMat);
    cradle1.position.y = 1.22;
    weaponGroup.add(cradle1);
    const cradle2 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 6, 16), trimMat);
    cradle2.position.y = 1.22;
    cradle2.rotation.y = Math.PI / 2;
    weaponGroup.add(cradle2);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), weaponBladeMat);
    orb.position.y = 1.22;
    weaponGroup.add(orb);
  } else {
    // Cleric Holy Warhammer / Sun Mace
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 1.48, 10), trimMat);
    shaft.position.y = 0.32;
    shaft.castShadow = true;
    weaponGroup.add(shaft);
    const hammerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.38, 8), armorMat);
    hammerHead.rotation.z = Math.PI / 2;
    hammerHead.position.y = 1.08;
    hammerHead.castShadow = true;
    weaponGroup.add(hammerHead);
    const sunRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 22), weaponBladeMat);
    sunRing.position.y = 1.08;
    weaponGroup.add(sunRing);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), accentGlowMat);
    core.position.y = 1.08;
    weaponGroup.add(core);
  }

  let weaponLight: THREE.PointLight | null = null;
  if (enableLights && (isGlowingRarity || classType === 'Arcanist' || classType === 'Cleric')) {
    weaponLight = new THREE.PointLight(
      isGlowingRarity ? rarityInfo.hex : new THREE.Color(cls.accentColor).getHex(),
      isGlowingRarity ? 2.1 : 1.05,
      7.5,
      2
    );
    weaponLight.position.set(0, 1.1, 0);
    weaponGroup.add(weaponLight);
  }

  let auraRing: THREE.Mesh | null = null;
  let rarityParticles: THREE.Points | null = null;

  if (isGlowingRarity) {
    auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.64, 0.74, 32),
      new THREE.MeshBasicMaterial({
        color: rarityInfo.hex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: weaponRarity === 'Legendary' ? 0.65 : 0.38,
        depthWrite: false,
      })
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;
    root.add(auraRing);

    const pCount = weaponRarity === 'Legendary' ? 32 : 16;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const angle = (i / pCount) * Math.PI * 2;
      const rad = 0.45 + Math.random() * 0.45;
      positions[i * 3] = Math.cos(angle) * rad;
      positions[i * 3 + 1] = 0.25 + Math.random() * 1.55;
      positions[i * 3 + 2] = Math.sin(angle) * rad;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: weaponRarity === 'Legendary' ? 0xfbbf24 : 0xc084fc,
      map: getSoftGlowParticleTexture(),
      size: weaponRarity === 'Legendary' ? 0.18 : 0.13,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    rarityParticles = new THREE.Points(pGeo, pMat);
    root.add(rarityParticles);
  }

  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.12, 20, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      wireframe: true,
      depthWrite: false,
    })
  );
  shieldDome.position.y = 0.98;
  shieldDome.visible = false;
  root.add(shieldDome);

  const buffRing = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.92, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  buffRing.rotation.x = -Math.PI / 2;
  buffRing.position.y = 0.05;
  buffRing.visible = false;
  root.add(buffRing);

  // Class Signature Magic Aura Ring (always active on local hero & squadmates)
  const classAuraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.52, 0.61, 32),
    new THREE.MeshBasicMaterial({
      color: cls.accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  classAuraRing.rotation.x = -Math.PI / 2;
  classAuraRing.position.y = 0.035;
  root.add(classAuraRing);

  return {
    root,
    pelvis,
    torso,
    neck,
    head,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg,
    leftShin,
    rightLeg,
    rightShin,
    cape,
    capeMesh,
    capeRestZ,
    weaponGroup,
    classAuraRing,
    auraRing,
    weaponLight,
    shieldDome,
    buffRing,
    rarityParticles,
    classType,
    rarity: weaponRarity,
    lastStrideSign: 1,
  };
}

/**
 * Independent Upper & Lower Body Animation Split:
 * - Lower body (pelvis, leftLeg/leftShin, rightLeg/rightShin, cape) reacts strictly to movement/dash/downed.
 * - Upper body (torso twist, leftArm/leftForearm, rightArm/rightForearm) plays attack/skill arcs
 *   using normalized attackProgress (0..1) WITHOUT ever stopping or freezing the running legs!
 */
export function animateHeroRig(
  rig: HeroRig,
  moveSpeedFactor: number, // 0 = idle, 0..1 = analog walk -> sprint
  upperAction: string,     // 'none' | 'attack' | 'skill1' | 'skill2' | 'skill3'
  attackProgress: number,  // 0..1 normalized swing/cast progress
  isDashing: boolean,
  isDowned: boolean,
  elapsed: number,
  dt: number,
  comboStep: 1 | 2 | 3 = 1,
  isStaggered = false,
  dashProgress = 0
): boolean {
  const alpha = 1 - Math.exp(-16 * dt);
  let footstepTriggered = false;

  if (isDowned) {
    rig.pelvis.position.y = THREE.MathUtils.lerp(rig.pelvis.position.y, 0.42, alpha);
    rig.pelvis.rotation.x = THREE.MathUtils.lerp(rig.pelvis.rotation.x, 0.35, alpha);
    rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, 0, alpha);
    rig.torso.rotation.set(0.25, 0, 0);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -1.1, alpha);
    rig.leftShin.rotation.x = THREE.MathUtils.lerp(rig.leftShin.rotation.x, 1.85, alpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -1.1, alpha);
    rig.rightShin.rotation.x = THREE.MathUtils.lerp(rig.rightShin.rotation.x, 1.85, alpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.5, alpha);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.5, alpha);
    return false;
  }

  if (isStaggered) {
    const tremor = Math.sin(elapsed * 34);
    rig.pelvis.position.y = THREE.MathUtils.lerp(rig.pelvis.position.y, 0.86, alpha);
    rig.pelvis.rotation.x = THREE.MathUtils.lerp(rig.pelvis.rotation.x, -0.18, alpha);
    rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, tremor * 0.14, alpha);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, -0.34, alpha);
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, tremor * 0.11, alpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.95, alpha);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.5, alpha);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.85, alpha);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.5, alpha);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -0.35, alpha);
    rig.leftShin.rotation.x = THREE.MathUtils.lerp(rig.leftShin.rotation.x, 0.65, alpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0.25, alpha);
    rig.rightShin.rotation.x = THREE.MathUtils.lerp(rig.rightShin.rotation.x, 0.35, alpha);
    rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, 0.45, alpha);
    return false;
  }

  // 1. LOWER BODY (Independent locomotion — forward dodge-roll tuck on Dash)
  if (isDashing) {
    const rollAngle = dashProgress > 0 ? dashProgress * Math.PI * 2 : 0.46;
    rig.pelvis.position.y = THREE.MathUtils.lerp(rig.pelvis.position.y, 0.72, alpha);
    rig.pelvis.rotation.x = rollAngle;
    rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, 0, alpha);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -0.85, alpha);
    rig.leftShin.rotation.x = THREE.MathUtils.lerp(rig.leftShin.rotation.x, 1.45, alpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -0.75, alpha);
    rig.rightShin.rotation.x = THREE.MathUtils.lerp(rig.rightShin.rotation.x, 1.35, alpha);
    rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, 1.05, alpha);
  } else if (moveSpeedFactor > 0.08) {
    const strideFreq = 7.5 + moveSpeedFactor * 4.4;
    const phase = elapsed * strideFreq;
    const swing = Math.sin(phase);
    const sign = swing >= 0 ? 1 : -1;
    if (sign !== rig.lastStrideSign) {
      rig.lastStrideSign = sign;
      footstepTriggered = true;
    }

    const amp = 0.44 + moveSpeedFactor * 0.42;
    rig.pelvis.position.y = 0.96 + Math.abs(Math.cos(phase)) * 0.058 * moveSpeedFactor;
    rig.pelvis.rotation.x = THREE.MathUtils.lerp(rig.pelvis.rotation.x, 0.1 * moveSpeedFactor, alpha);

    rig.leftLeg.rotation.x = swing * amp;
    rig.rightLeg.rotation.x = -swing * amp;
    rig.leftShin.rotation.x = Math.max(0, -swing) * 0.92 + 0.14;
    rig.rightShin.rotation.x = Math.max(0, swing) * 0.92 + 0.14;

    rig.cape.rotation.x = 0.28 + moveSpeedFactor * 0.45 + Math.sin(phase * 2) * 0.09;
    rig.capeMesh.rotation.z = Math.sin(phase) * 0.04;
  } else {
    const breath = Math.sin(elapsed * 2.3);
    rig.pelvis.position.y = THREE.MathUtils.lerp(rig.pelvis.position.y, 0.96 + breath * 0.01, alpha);
    rig.pelvis.rotation.x = THREE.MathUtils.lerp(rig.pelvis.rotation.x, 0, alpha);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, alpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, alpha);
    rig.leftShin.rotation.x = THREE.MathUtils.lerp(rig.leftShin.rotation.x, 0.04, alpha);
    rig.rightShin.rotation.x = THREE.MathUtils.lerp(rig.rightShin.rotation.x, 0.04, alpha);
    rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, 0.1 + breath * 0.03, alpha);
    rig.capeMesh.rotation.z = THREE.MathUtils.lerp(rig.capeMesh.rotation.z, 0, alpha);
  }

  // 2. UPPER BODY (3-Hit Combo with windup anticipation & hip follow-through + Skill kinematics)
  if (isDashing) {
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.48, alpha);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, 0, alpha);
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, alpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.95, alpha);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0, alpha);
    rig.leftForearm.rotation.x = -0.9;
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.95, alpha);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0, alpha);
    rig.rightForearm.rotation.x = -0.9;
  } else if (upperAction !== 'none') {
    const p = THREE.MathUtils.clamp(attackProgress, 0, 1);
    const castRaise = upperAction === 'skill1' || upperAction === 'skill3';
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, alpha);

    if ((rig.classType === 'Arcanist' || rig.classType === 'Cleric') && castRaise) {
      const surge = Math.sin(p * Math.PI);
      rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, 0.08 * surge, alpha);
      rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, 0.22 * surge, alpha);
      rig.torso.rotation.x = -0.14 * surge;
      rig.rightArm.rotation.x = -1.1 - surge * 1.2;
      rig.rightArm.rotation.z = 0;
      rig.rightForearm.rotation.x = -0.35;
      rig.leftArm.rotation.x = -0.8 - surge * 0.9;
      rig.leftArm.rotation.z = 0;
      rig.leftForearm.rotation.x = -0.4;
    } else if (upperAction === 'attack' && comboStep === 2) {
      // Hit 2: Crisp horizontal backhand sweep with torso/hip twist
      const sweep = p < 0.24 ? -1.25 * (p / 0.24) : -1.25 + ((p - 0.24) / 0.76) * 2.75;
      rig.pelvis.rotation.y = sweep * 0.22;
      rig.torso.rotation.y = sweep * 0.62;
      rig.torso.rotation.x = 0.16;
      rig.rightArm.rotation.x = -1.48;
      rig.rightArm.rotation.z = -1.18 + sweep * 0.96;
      rig.rightForearm.rotation.x = -0.25;
      rig.leftArm.rotation.x = rig.classType === 'Shadowblade' ? -1.35 : -0.75;
      rig.leftArm.rotation.z = 0;
      rig.leftForearm.rotation.x = -0.55;
    } else if (upperAction === 'attack' && comboStep === 3) {
      // Hit 3 (Finisher): Heavy overhead anticipation windup -> crushing downward follow-through lean
      const slam = p < 0.34 ? -(p / 0.34) * 1.15 : -1.15 + ((p - 0.34) / 0.66) * 2.55;
      rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, 0.12, alpha);
      rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, 0.14, alpha);
      rig.torso.rotation.x = p < 0.34 ? -0.24 * (p / 0.34) : 0.38 * Math.min(1, (p - 0.34) / 0.36);
      rig.rightArm.rotation.x = -2.28 + slam * 1.3;
      rig.rightArm.rotation.z = 0.08;
      rig.rightForearm.rotation.x = -0.2;
      rig.leftArm.rotation.x = rig.classType === 'Shadowblade' ? -2.1 + slam * 1.2 : -1.2 + slam * 0.45;
      rig.leftArm.rotation.z = 0;
      rig.leftForearm.rotation.x = -0.45;
    } else {
      // Hit 1 & melee skills: Fast diagonal upper-right to lower-left cleave
      const slashArc = p < 0.26 ? -1.05 * (p / 0.26) : -1.05 + ((p - 0.26) / 0.74) * 2.4;
      rig.pelvis.rotation.y = -slashArc * 0.18;
      rig.torso.rotation.y = -slashArc * 0.42;
      rig.torso.rotation.x = 0.2;
      rig.rightArm.rotation.x = -1.28 + slashArc * 0.98;
      rig.rightArm.rotation.z = -0.42 + slashArc * 0.58;
      rig.rightForearm.rotation.x = -0.45;
      rig.leftArm.rotation.x = rig.classType === 'Shadowblade' ? -1.1 - slashArc * 0.85 : -0.68;
      rig.leftArm.rotation.z = 0;
      rig.leftForearm.rotation.x = -0.65;
    }
  } else if (moveSpeedFactor > 0.08) {
    const strideFreq = 7.5 + moveSpeedFactor * 4.4;
    const armSwing = Math.sin(elapsed * strideFreq) * (0.45 + moveSpeedFactor * 0.35);
    rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, 0, alpha);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, armSwing * 0.14, alpha);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.08 * moveSpeedFactor, alpha);
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, alpha);
    rig.leftArm.rotation.x = -armSwing;
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0, alpha);
    rig.leftForearm.rotation.x = -0.45;
    rig.rightArm.rotation.x = armSwing * 0.7 - 0.25;
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0, alpha);
    rig.rightForearm.rotation.x = -0.5;
  } else {
    const breath = Math.sin(elapsed * 2.3);
    rig.pelvis.rotation.y = THREE.MathUtils.lerp(rig.pelvis.rotation.y, 0, alpha);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, 0, alpha);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0, alpha);
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, alpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, breath * 0.04, alpha);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0, alpha);
    rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -0.25, alpha);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.18 - breath * 0.04, alpha);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0, alpha);
    rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -0.3, alpha);
  }

  // Dynamic billowing cloth wave on cape hem
  if (rig.capeRestZ) {
    const pos = rig.capeMesh.geometry.attributes.position as THREE.BufferAttribute;
    const waveAmp = isDashing ? 0.16 : 0.038 + moveSpeedFactor * 0.095;
    const waveFreq = isDashing ? 14 : 4.2 + moveSpeedFactor * 6.5;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const normY = Math.min(1, Math.max(0, -y / 1.12));
      if (normY > 0.14) {
        const x = pos.getX(i);
        const ripple = Math.sin(elapsed * waveFreq - normY * 3.8 + x * 4.5) * waveAmp * normY;
        pos.setZ(i, rig.capeRestZ[i] + ripple);
      }
    }
    pos.needsUpdate = true;
  }

  rig.classAuraRing.rotation.z -= dt * 0.85;
  if (rig.auraRing) rig.auraRing.rotation.z += dt * 1.1;
  if (rig.rarityParticles) rig.rarityParticles.rotation.y += dt * 1.4;

  return footstepTriggered;
}

export interface MonsterMeshRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLimb: THREE.Object3D;
  rightLimb: THREE.Object3D;
  wingsGroup?: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  enrageAura?: THREE.Mesh;
  mainMaterial?: THREE.MeshStandardMaterial;
  accentMaterial?: THREE.MeshStandardMaterial;
  wingMaterial?: THREE.MeshStandardMaterial;
  coreMaterial?: THREE.MeshStandardMaterial;
  bladeMaterial?: THREE.MeshStandardMaterial;
  isBoss: boolean;
  isTrainingDummy?: boolean;
}

export function createTrainingDummyRig(
  isBossType: boolean,
  shadowTex: THREE.Texture
): MonsterMeshRig {
  const shared = getSharedMaterialTextures();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const scale = isBossType ? 1.24 : 1.0;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8 * scale, 1.8 * scale),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c4028,
    roughness: 0.88,
    metalness: 0.08,
    bumpMap: shared.bark.bumpMap,
    bumpScale: 0.04,
  });
  const strawMat = new THREE.MeshStandardMaterial({
    color: isBossType ? 0x451a1a : 0xb48a4d,
    roughness: 0.85,
    metalness: 0.06,
    bumpMap: shared.cloth.bumpMap,
    bumpScale: 0.035,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: isBossType ? 0x1e202b : 0x94a3b8,
    metalness: 0.86,
    roughness: 0.24,
    clearcoat: 0.3,
    bumpMap: shared.metal.bumpMap,
    bumpScale: 0.02,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: isBossType ? 0xef4444 : 0xd9a044,
    emissive: new THREE.Color(isBossType ? 0x991b1b : 0x78350f),
    emissiveIntensity: isBossType ? 0.85 : 0.25,
    metalness: 0.8,
    roughness: 0.22,
  });

  // Heavy stone plinth (non-moving base)
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * scale, 0.74 * scale, 0.24, 12), steelMat);
  plinth.position.y = 0.12;
  plinth.receiveShadow = true;
  root.add(plinth);

  // Upright timber post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.14 * scale, 1.95 * scale, 8), woodMat);
  post.position.y = 1.05 * scale;
  post.castShadow = true;
  body.add(post);

  // Armored dummy torso & breastplate
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.25 * scale, 0.88 * scale, 12), strawMat);
  torso.position.y = 1.25 * scale;
  torso.castShadow = true;
  body.add(torso);

  const chestPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34 * scale, 0.28 * scale, 0.62 * scale, 12, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
    steelMat
  );
  chestPlate.position.y = 1.28 * scale;
  chestPlate.castShadow = true;
  body.add(chestPlate);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.28 * scale, 0.12, 12), crestMat);
  belt.position.y = 0.92 * scale;
  body.add(belt);

  // Crossbar arms + Pauldrons + Optional Shield on Boss Dummy
  const leftLimb = new THREE.Group();
  leftLimb.position.set(-0.42 * scale, 1.56 * scale, 0);
  const lArmBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.56 * scale, 8), woodMat);
  lArmBeam.rotation.z = Math.PI / 2;
  lArmBeam.position.x = -0.18 * scale;
  const lPauldron = new THREE.Mesh(
    new THREE.SphereGeometry(0.18 * scale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    steelMat
  );
  lPauldron.rotation.z = 0.35;
  leftLimb.add(lArmBeam, lPauldron);

  const rightLimb = new THREE.Group();
  rightLimb.position.set(0.42 * scale, 1.56 * scale, 0);
  const rArmBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.56 * scale, 8), woodMat);
  rArmBeam.rotation.z = Math.PI / 2;
  rArmBeam.position.x = 0.18 * scale;
  const rPauldron = new THREE.Mesh(
    new THREE.SphereGeometry(0.18 * scale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    steelMat
  );
  rPauldron.rotation.z = -0.35;
  rightLimb.add(rArmBeam, rPauldron);

  if (isBossType) {
    const shield = new THREE.Mesh(createKiteShieldGeometry(), steelMat);
    shield.scale.setScalar(1.15);
    shield.position.set(-0.34 * scale, -0.12 * scale, 0.16);
    shield.rotation.y = -0.3;
    leftLimb.add(shield);

    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), crestMat);
    shieldBoss.position.set(-0.34 * scale, -0.12 * scale, 0.24);
    leftLimb.add(shieldBoss);
  }
  body.add(leftLimb, rightLimb);

  // Knight Helm
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.2 * scale, 0.34 * scale, 12), steelMat);
  helm.position.y = 1.95 * scale;
  helm.castShadow = true;
  body.add(helm);

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.195 * scale, 0.195 * scale, 0.07 * scale, 12, 1, false, -0.9, 1.8), crestMat);
  visor.position.set(0, 1.94 * scale, 0.02);
  body.add(visor);

  if (isBossType) {
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.38, 7), crestMat);
      horn.position.set(side * 0.22, 2.2, 0);
      horn.rotation.z = -side * 0.55;
      body.add(horn);
    });
  }

  return {
    root,
    body,
    leftLimb,
    rightLimb,
    eyeMeshes: [],
    isBoss: isBossType,
    isTrainingDummy: true,
  };
}

export function createMonsterMeshRig(
  kind: string,
  isBoss: boolean,
  shadowTex: THREE.Texture,
  enableLights = true,
  isMiniBoss = false
): MonsterMeshRig {
  const shared = getSharedMaterialTextures();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  if (isMiniBoss && !isBoss) {
    body.scale.setScalar(1.48);
  }

  const scale = isBoss ? 2.35 : isMiniBoss ? 1.55 : 1.0;
  const shadowGeo = getCachedGeo(`m_shadow_plane:${scale}`, () => new THREE.PlaneGeometry(1.7 * scale, 1.7 * scale));
  const shadowMat = getCachedMat('m_shadow_mat', () =>
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
  );
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const colorMap: Record<string, { main: number; accent: number; eye: number }> = {
    goblin: { main: 0x4d7c0f, accent: 0x713f12, eye: 0xfef08a },
    wolf: { main: 0x52525b, accent: 0x27272a, eye: 0xf97316 },
    treant: { main: 0x453020, accent: 0x15803d, eye: 0x4ade80 },
    golem: { main: 0x334155, accent: 0x38bdf8, eye: 0x22d3ee },
    wyvern: { main: 0x2b3648, accent: 0x38bdf8, eye: 0xfde047 },
    sentinel: { main: 0x1e1b4b, accent: 0x38bdf8, eye: 0x67e8f9 },
    valkyrie: { main: 0xcfe8ff, accent: 0x38bdf8, eye: 0xe0f2fe },
    skeleton: { main: 0xd6d3d1, accent: 0x3f3f46, eye: 0xef4444 },
    ghoul: { main: 0x3f6212, accent: 0x1c1917, eye: 0xa3e635 },
    sovereign: { main: 0xe7e5e4, accent: 0x7e22ce, eye: 0xc084fc },
    stalker: { main: 0x450a0a, accent: 0x84cc16, eye: 0xfacc15 },
    witch: { main: 0x581c87, accent: 0xdc2626, eye: 0xf43f5e },
    hydra: { main: 0x31102f, accent: 0x65a30d, eye: 0xef4444 },
    leviathan: { main: 0x0f3b4a, accent: 0x2dd4bf, eye: 0x99f6e4 },
    behemoth: { main: 0x1e1110, accent: 0xf97316, eye: 0xfef08a },
    demon: { main: 0x7f1d1d, accent: 0x18181b, eye: 0xfbbf24 },
    seraph: { main: 0x1e1b4b, accent: 0xf43f5e, eye: 0xfca5a5 },
    malakor: { main: 0x111118, accent: 0xdc2626, eye: 0xf59e0b },
  };

  const palette = colorMap[kind] || colorMap.goblin;
  const createMainMat = () =>
    new THREE.MeshStandardMaterial({
      color: palette.main,
      roughness: kind === 'treant' || kind === 'golem' ? 0.92 : 0.45,
      metalness: kind === 'treant' || kind === 'wolf' || kind === 'golem' ? 0.1 : 0.62,
      bumpMap: kind === 'treant' ? shared.bark.bumpMap : kind === 'golem' ? shared.stone.bumpMap : shared.metal.bumpMap,
      bumpScale: kind === 'treant' || kind === 'golem' ? 0.065 : 0.025,
    });
  const createAccentMat = () =>
    new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.25,
      metalness: 0.72,
      emissive: isBoss || kind === 'golem' || kind === 'sentinel' ? new THREE.Color(palette.accent) : new THREE.Color(0x000000),
      emissiveIntensity: isBoss ? 0.5 : kind === 'golem' || kind === 'sentinel' ? 0.9 : 0,
    });

  // Non-boss monsters share cached materials; Bosses own dedicated materials for Phase 2 Enrage modulation
  const mainMat = isBoss ? createMainMat() : getCachedMat(`m_main:${kind}`, createMainMat);
  const accentMat = isBoss ? createAccentMat() : getCachedMat(`m_accent:${kind}`, createAccentMat);
  const eyeMat = getCachedMat(`m_eye:${palette.eye}`, () => new THREE.MeshBasicMaterial({ color: palette.eye }));

  const eyeMeshes: THREE.Mesh[] = [];
  let leftLimb: THREE.Object3D = new THREE.Group();
  let rightLimb: THREE.Object3D = new THREE.Group();
  let wingsGroup: THREE.Group | undefined;

  let coreMaterial: THREE.MeshStandardMaterial | undefined;
  let wingMaterial: THREE.MeshStandardMaterial | undefined;
  let bladeMaterial: THREE.MeshStandardMaterial | undefined;

  if (kind === 'treant') {
    // Boss 1: Elder Treant — curved gnarled TubeGeometry roots, thorny trunk, glowing heartwood crystal, mossy canopy & antlers
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2;
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.4, 1.35, Math.sin(a) * 0.4),
        new THREE.Vector3(Math.cos(a) * 0.9, 0.65, Math.sin(a) * 0.9),
        new THREE.Vector3(Math.cos(a) * 1.4, 0.05, Math.sin(a) * 1.4),
      ]);
      const rootMesh = new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 8, 0.26, 7, false), mainMat);
      rootMesh.castShadow = true;
      body.add(rootMesh);
    }
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.08, 2.7, 9), mainMat);
    trunk.position.y = 1.95;
    trunk.castShadow = true;
    body.add(trunk);

    const heartCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.65 })
    );
    heartCore.position.set(0, 2.2, 0.75);
    body.add(heartCore);
    if (enableLights) {
      const pt = new THREE.PointLight(0x4ade80, 2.8, 12, 2);
      pt.position.set(0, 2.2, 1.15);
      body.add(pt);
    }

    const head = new THREE.Mesh(createRoughRockGeometry(0.68, 1, 3), mainMat);
    head.position.y = 3.55;
    body.add(head);

    [-0.55, 0.55].forEach((hx) => {
      const antlerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(hx * 0.6, 3.8, 0),
        new THREE.Vector3(hx * 1.3, 4.45, -0.1),
        new THREE.Vector3(hx * 1.65, 5.05, 0.1),
      ]);
      const antler = new THREE.Mesh(new THREE.TubeGeometry(antlerCurve, 8, 0.11, 6, false), mainMat);
      body.add(antler);
      const foliage = new THREE.Mesh(createRoughRockGeometry(0.78, 1, hx + 5), accentMat);
      foliage.position.set(hx * 1.4, 4.15, -0.1);
      body.add(foliage);
    });

    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.12), eyeMat);
    e1.position.set(-0.22, 3.6, 0.54);
    const e2 = e1.clone();
    e2.position.x = 0.22;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    leftLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.4, 7), mainMat);
    leftLimb.position.set(-1.25, 2.35, 0.2);
    leftLimb.rotation.z = 0.35;
    leftLimb.castShadow = true;
    rightLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.4, 7), mainMat);
    rightLimb.position.set(1.25, 2.35, 0.2);
    rightLimb.rotation.z = -0.35;
    rightLimb.castShadow = true;
    body.add(leftLimb, rightLimb);
  } else if (kind === 'malakor') {
    // Final Boss: Malakor, The Fallen King — obsidian lava-cracked plate armor, curved demon horns, wide crimson-veined bat wings & colossal flaming greatsword
    const lavaArmorMat = new THREE.MeshStandardMaterial({
      map: shared.lavaArmor.map,
      bumpMap: shared.lavaArmor.bumpMap,
      bumpScale: 0.05,
      roughnessMap: shared.lavaArmor.roughnessMap,
      emissiveMap: shared.lavaArmor.emissiveMap,
      emissive: new THREE.Color(0xff4500),
      emissiveIntensity: 1.3,
      metalness: 0.78,
      roughness: 0.28,
    });
    // Replace mainMaterial reference for Enrage scaling
    mainMat.emissiveMap = shared.lavaArmor.emissiveMap ?? null;
    mainMat.emissive = new THREE.Color(0xff4500);
    mainMat.emissiveIntensity = 1.25;

    [-0.4, 0.4].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.17, 1.58, 10), lavaArmorMat);
      leg.position.set(lx, 0.79, 0);
      leg.castShadow = true;
      body.add(leg);
      const knee = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 6), accentMat);
      knee.position.set(lx, 0.92, 0.22);
      knee.rotation.x = Math.PI * 0.35;
      body.add(knee);
    });

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.52, 1.72, 12), lavaArmorMat);
    chest.position.y = 2.28;
    chest.scale.set(1.12, 1, 0.88);
    chest.castShadow = true;
    body.add(chest);

    coreMaterial = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xef4444,
      emissiveIntensity: 2.35,
      roughness: 0.2,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), coreMaterial);
    core.position.set(0, 2.42, 0.74);
    core.scale.set(1.0, 1.35, 0.55);
    body.add(core);

    const capeMat = new THREE.MeshPhysicalMaterial({
      color: 0x450a0a,
      roughness: 0.85,
      sheen: 0.5,
      bumpMap: shared.cloth.bumpMap,
      bumpScale: 0.03,
      side: THREE.DoubleSide,
    });
    const cape = new THREE.Mesh(createPleatedCapeGeometry(1.75, 2.5, true), capeMat);
    cape.position.set(0, 2.92, -0.64);
    cape.rotation.x = 0.16;
    body.add(cape);

    const head = new THREE.Mesh(createRoughRockGeometry(0.45, 1, 9), lavaArmorMat);
    head.position.y = 3.45;
    head.castShadow = true;
    body.add(head);

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.072, 8, 16), accentMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 3.78;
    body.add(crown);

    [-1, 1].forEach((side) => {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.24, 3.68, 0),
        new THREE.Vector3(side * 0.72, 4.18, -0.1),
        new THREE.Vector3(side * 1.05, 4.78, 0.18),
      ]);
      const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 10, 0.095, 7, false), accentMat);
      body.add(horn);
    });

    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.095), eyeMat);
    e1.position.set(-0.16, 3.48, 0.38);
    const e2 = e1.clone();
    e2.position.x = 0.16;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    // Wide Sculpted Scalloped Demon Bat Wings with Crimson Vein Glow
    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 2.8, -0.44);
    body.add(wingsGroup);
    wingMaterial = new THREE.MeshStandardMaterial({
      color: 0x26080d,
      roughness: 0.64,
      metalness: 0.22,
      emissive: 0x991b1b,
      emissiveIntensity: 0.68,
      side: THREE.DoubleSide,
    });
    const wingGeo = createScallopedWingGeometry(3.05, 2.15);
    [-1, 1].forEach((side) => {
      const wingArm = new THREE.Group();
      wingArm.position.x = side * 0.38;
      wingArm.rotation.y = side * 0.26;

      const membrane = new THREE.Mesh(wingGeo, wingMaterial!);
      membrane.scale.x = side;
      membrane.castShadow = true;
      wingArm.add(membrane);

      const boneCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 1.35, 1.05, 0.05),
        new THREE.Vector3(side * 2.95, 0.65, 0.02),
      ]);
      const wingBone = new THREE.Mesh(new THREE.TubeGeometry(boneCurve, 8, 0.072, 6, false), lavaArmorMat);
      wingArm.add(wingBone);

      wingsGroup!.add(wingArm);
    });

    leftLimb = new THREE.Group();
    leftLimb.position.set(-1.05, 2.84, 0);
    const lPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lavaArmorMat);
    const lSpike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.52, 6), accentMat);
    lSpike.position.set(-0.22, 0.34, 0);
    lSpike.rotation.z = 0.55;
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 1.45, 8), lavaArmorMat);
    lArm.position.y = -0.72;
    [-0.1, 0, 0.1].forEach((cx) => {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.42, 5), accentMat);
      claw.position.set(cx, -1.52, 0.12);
      claw.rotation.x = Math.PI * 0.72;
      leftLimb.add(claw);
    });
    leftLimb.add(lPauldron, lSpike, lArm);

    rightLimb = new THREE.Group();
    rightLimb.position.set(1.05, 2.84, 0);
    const rPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lavaArmorMat);
    const rSpike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.52, 6), accentMat);
    rSpike.position.set(0.22, 0.34, 0);
    rSpike.rotation.z = -0.55;
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 1.45, 8), lavaArmorMat);
    rArm.position.y = -0.72;

    bladeMaterial = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xdc2626,
      emissiveIntensity: 2.05,
      metalness: 0.72,
      roughness: 0.18,
    });
    const colossalBlade = new THREE.Mesh(createSculptedSwordGeometry(3.45, 0.38), bladeMaterial);
    colossalBlade.position.set(0, -1.25, 0.22);
    colossalBlade.rotation.x = Math.PI / 2 - 0.18;
    rightLimb.add(rPauldron, rSpike, rArm, colossalBlade);

    if (enableLights) {
      const swordLight = new THREE.PointLight(0xef4444, 4.2, 17, 1.7);
      swordLight.position.set(0, -1.25, 1.9);
      rightLimb.add(swordLight);
    }

    body.add(leftLimb, rightLimb);
  } else if (kind === 'valkyrie') {
    // Boss 3: Glacial Valkyrie — frost-armored empress with crystalline ice wings, ice crown & frost greatsword
    const frostArmorMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      metalness: 0.78,
      roughness: 0.18,
      clearcoat: 0.8,
      envMapIntensity: 1.25,
    });
    const iceGlowMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.3,
    });
    [-0.3, 0.3].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 1.45, 10), frostArmorMat);
      leg.position.set(lx, 0.72, 0);
      leg.castShadow = true;
      body.add(leg);
    });
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.42, 1.5, 12), frostArmorMat);
    chest.position.y = 2.05;
    chest.castShadow = true;
    body.add(chest);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), iceGlowMat);
    core.position.set(0, 2.25, 0.56);
    body.add(core);
    coreMaterial = iceGlowMat;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), frostArmorMat);
    head.position.y = 3.12;
    body.add(head);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 16), iceGlowMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 3.4;
    body.add(crown);
    [-1, 1].forEach((side) => {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7, 5), iceGlowMat);
      spire.position.set(side * 0.34, 3.65, 0);
      spire.rotation.z = -side * 0.35;
      body.add(spire);
    });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.065), eyeMat);
    e1.position.set(-0.11, 3.16, 0.28);
    const e2 = e1.clone();
    e2.position.x = 0.11;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 2.55, -0.35);
    body.add(wingsGroup);
    wingMaterial = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.3,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const vWingGeo = createScallopedWingGeometry(2.45, 1.8);
    [-1, 1].forEach((side) => {
      const w = new THREE.Mesh(vWingGeo, wingMaterial!);
      w.scale.x = side;
      w.position.x = side * 0.28;
      w.rotation.y = side * 0.22;
      wingsGroup!.add(w);
    });

    leftLimb = new THREE.Group();
    leftLimb.position.set(-0.82, 2.48, 0);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 1.2, 8), frostArmorMat);
    lArm.position.y = -0.6;
    const iceShield = new THREE.Mesh(createKiteShieldGeometry(), iceGlowMat);
    iceShield.scale.setScalar(1.5);
    iceShield.position.set(-0.18, -0.75, 0.22);
    iceShield.rotation.y = -0.45;
    leftLimb.add(lArm, iceShield);

    rightLimb = new THREE.Group();
    rightLimb.position.set(0.82, 2.48, 0);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 1.2, 8), frostArmorMat);
    rArm.position.y = -0.6;
    bladeMaterial = iceGlowMat;
    const frostBlade = new THREE.Mesh(createSculptedSwordGeometry(2.85, 0.28), iceGlowMat);
    frostBlade.position.set(0, -1.05, 0.2);
    frostBlade.rotation.x = Math.PI / 2 - 0.18;
    rightLimb.add(rArm, frostBlade);
    body.add(leftLimb, rightLimb);
  } else if (kind === 'leviathan') {
    // Boss 6: Leviathan Warden — abyssal sea titan with glowing bioluminescent fins & coral trident
    const seaMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f3b4a,
      roughness: 0.28,
      metalness: 0.45,
      clearcoat: 0.65,
      bumpMap: shared.stone.bumpMap,
      bumpScale: 0.035,
    });
    const bioMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });
    coreMaterial = bioMat;
    [-0.36, 0.36].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 1.45, 10), seaMat);
      leg.position.set(lx, 0.72, 0);
      leg.castShadow = true;
      body.add(leg);
    });
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.5, 1.65, 12), seaMat);
    chest.position.y = 2.15;
    chest.castShadow = true;
    body.add(chest);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), bioMat);
    core.position.set(0, 2.25, 0.65);
    body.add(core);

    const head = new THREE.Mesh(createRoughRockGeometry(0.4, 1, 21), seaMat);
    head.position.y = 3.28;
    body.add(head);
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 4), bioMat);
      fin.position.set(side * 0.42, 3.45, -0.05);
      fin.rotation.z = -side * 0.7;
      body.add(fin);
    });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.085), eyeMat);
    e1.position.set(-0.15, 3.34, 0.34);
    const e2 = e1.clone();
    e2.position.x = 0.15;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 2.5, -0.38);
    body.add(wingsGroup);
    wingMaterial = bioMat;
    const finWingGeo = createScallopedWingGeometry(2.35, 1.7);
    [-1, 1].forEach((side) => {
      const w = new THREE.Mesh(finWingGeo, bioMat);
      w.scale.x = side;
      w.position.x = side * 0.35;
      w.rotation.y = side * 0.32;
      wingsGroup!.add(w);
    });

    leftLimb = new THREE.Group();
    leftLimb.position.set(-0.95, 2.6, 0);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 1.35, 8), seaMat);
    lArm.position.y = -0.68;
    leftLimb.add(lArm);

    rightLimb = new THREE.Group();
    rightLimb.position.set(0.95, 2.6, 0);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 1.35, 8), seaMat);
    rArm.position.y = -0.68;
    const tridentShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 8), bioMat);
    tridentShaft.position.set(0, -1.15, 0.22);
    tridentShaft.rotation.x = Math.PI / 2 - 0.15;
    [-0.28, 0, 0.28].forEach((tx) => {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.65, 5), bioMat);
      prong.position.set(tx, 1.65, 0);
      tridentShaft.add(prong);
    });
    rightLimb.add(rArm, tridentShaft);
    body.add(leftLimb, rightLimb);
  } else if (kind === 'behemoth') {
    // Boss 7: Infernal Behemoth — towering caldera colossus with obsidian-magma armor & molten mace
    const lavaArmorMat = new THREE.MeshStandardMaterial({
      map: shared.lavaArmor.map,
      bumpMap: shared.lavaArmor.bumpMap,
      bumpScale: 0.06,
      roughnessMap: shared.lavaArmor.roughnessMap,
      emissiveMap: shared.lavaArmor.emissiveMap,
      emissive: new THREE.Color(0xf97316),
      emissiveIntensity: 1.45,
      metalness: 0.7,
      roughness: 0.32,
    });
    coreMaterial = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    });
    [-0.45, 0.45].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 1.45, 9), lavaArmorMat);
      leg.position.set(lx, 0.72, 0);
      leg.castShadow = true;
      body.add(leg);
    });
    const chest = new THREE.Mesh(createRoughRockGeometry(1.18, 1, 17), lavaArmorMat);
    chest.position.y = 2.25;
    chest.scale.set(1.18, 1.15, 0.95);
    chest.castShadow = true;
    body.add(chest);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), coreMaterial);
    core.position.set(0, 2.32, 0.85);
    body.add(core);
    for (let i = 0; i < 4; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 5), coreMaterial);
      spine.position.set((i % 2 === 0 ? -1 : 1) * 0.48, 2.8 + Math.floor(i / 2) * 0.5, -0.58);
      spine.rotation.x = -0.55;
      body.add(spine);
    }

    const head = new THREE.Mesh(createRoughRockGeometry(0.45, 1, 25), lavaArmorMat);
    head.position.y = 3.45;
    body.add(head);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 6), coreMaterial);
      horn.position.set(side * 0.42, 3.82, 0.12);
      horn.rotation.z = -side * 0.6;
      horn.rotation.x = 0.25;
      body.add(horn);
    });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.095), eyeMat);
    e1.position.set(-0.17, 3.5, 0.38);
    const e2 = e1.clone();
    e2.position.x = 0.17;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    leftLimb = new THREE.Group();
    leftLimb.position.set(-1.18, 2.65, 0);
    const lFist = new THREE.Mesh(createRoughRockGeometry(0.36, 0, 31), lavaArmorMat);
    lFist.position.y = -0.95;
    lFist.scale.set(0.95, 1.6, 0.95);
    leftLimb.add(lFist);

    rightLimb = new THREE.Group();
    rightLimb.position.set(1.18, 2.65, 0);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.35, 8), lavaArmorMat);
    rArm.position.y = -0.68;
    const maceHead = new THREE.Mesh(createRoughRockGeometry(0.48, 0, 41), coreMaterial);
    maceHead.position.set(0, -1.35, 1.35);
    const maceShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.3, 8), lavaArmorMat);
    maceShaft.position.set(0, -1.25, 0.45);
    maceShaft.rotation.x = Math.PI / 2 - 0.15;
    rightLimb.add(rArm, maceShaft, maceHead);
    body.add(leftLimb, rightLimb);
  } else if (kind === 'golem' || kind === 'sentinel') {
    // Arcane Golem / Sentinel: Porous fractured stone boulders + glowing cyan crystal core & spires (shared geometries)
    const s = isBoss ? 1.85 : 1.05;
    const boulderTorso = new THREE.Mesh(
      getCachedGeo(`m_rock:${0.62 * s}:1:7`, () => createRoughRockGeometry(0.62 * s, 1, 7)),
      mainMat
    );
    boulderTorso.position.y = 1.4 * s;
    boulderTorso.scale.set(1.15, 1.18, 0.85);
    boulderTorso.castShadow = true;
    body.add(boulderTorso);

    const crystalCore = new THREE.Mesh(
      getCachedGeo(`m_oct:${0.28 * s}`, () => new THREE.OctahedronGeometry(0.28 * s, 0)),
      accentMat
    );
    crystalCore.position.set(0, 1.45 * s, 0.45 * s);
    body.add(crystalCore);

    const shardGeo = getCachedGeo(`m_oct:${0.22 * s}`, () => new THREE.OctahedronGeometry(0.22 * s, 0));
    [-0.65 * s, 0.65 * s].forEach((sx, idx) => {
      const shard = new THREE.Mesh(shardGeo, accentMat);
      shard.scale.set(0.7, 1.9, 0.7);
      shard.position.set(sx, 2.05 * s, -0.1 * s);
      shard.rotation.z = idx === 0 ? 0.35 : -0.35;
      body.add(shard);
    });

    if (enableLights && isBoss) {
      const pt = new THREE.PointLight(palette.accent, 3.2, 8, 2);
      pt.position.set(0, 1.5 * s, 0.7 * s);
      body.add(pt);
    }

    const head = new THREE.Mesh(
      getCachedGeo(`m_rock:${0.28 * s}:1:2`, () => createRoughRockGeometry(0.28 * s, 1, 2)),
      mainMat
    );
    head.position.y = 2.15 * s;
    head.castShadow = true;
    body.add(head);

    const eyeGeo = getCachedGeo(`m_sph:${0.06 * s}`, () => new THREE.SphereGeometry(0.06 * s));
    const e1 = new THREE.Mesh(eyeGeo, eyeMat);
    e1.position.set(-0.09 * s, 2.18 * s, 0.24 * s);
    const e2 = e1.clone();
    e2.position.x = 0.09 * s;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    [-0.28 * s, 0.28 * s].forEach((lx) => {
      const leg = new THREE.Mesh(
        getCachedGeo(`m_rock:${0.24 * s}:0:${lx}`, () => createRoughRockGeometry(0.24 * s, 0, lx)),
        mainMat
      );
      leg.scale.set(0.85, 1.7, 0.85);
      leg.position.set(lx, 0.44 * s, 0);
      leg.castShadow = true;
      body.add(leg);
    });

    leftLimb = new THREE.Group();
    leftLimb.position.set(-0.82 * s, 1.55 * s, 0);
    const lFist = new THREE.Mesh(
      getCachedGeo(`m_rock:${0.27 * s}:0:11`, () => createRoughRockGeometry(0.27 * s, 0, 11)),
      mainMat
    );
    lFist.position.y = -0.55 * s;
    lFist.scale.set(0.95, 1.65, 0.95);
    leftLimb.add(lFist);

    rightLimb = new THREE.Group();
    rightLimb.position.set(0.82 * s, 1.55 * s, 0);
    const rFist = new THREE.Mesh(
      getCachedGeo(`m_rock:${0.27 * s}:0:13`, () => createRoughRockGeometry(0.27 * s, 0, 13)),
      mainMat
    );
    rFist.position.y = -0.55 * s;
    rFist.scale.set(0.95, 1.65, 0.95);
    rightLimb.add(rFist);
    body.add(leftLimb, rightLimb);
  } else if (kind === 'wolf' || kind === 'stalker') {
    const torsoGeo = getCachedGeo('m_wolf_torso', () => {
      const spineProfile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.22, 0.15),
        new THREE.Vector2(0.32, 0.55),
        new THREE.Vector2(0.28, 1.05),
        new THREE.Vector2(0.35, 1.35),
        new THREE.Vector2(0.18, 1.55),
        new THREE.Vector2(0.0, 1.6),
      ];
      return new THREE.LatheGeometry(spineProfile, 12);
    });
    const torso = new THREE.Mesh(torsoGeo, mainMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.72, -0.78);
    torso.scale.set(0.95, 1, 0.92);
    torso.castShadow = true;
    body.add(torso);

    const neck = new THREE.Mesh(getCachedGeo('m_wolf_neck', () => new THREE.CylinderGeometry(0.18, 0.26, 0.45, 9)), mainMat);
    neck.position.set(0, 0.92, 0.58);
    neck.rotation.x = 0.5;
    body.add(neck);

    const snout = new THREE.Mesh(getCachedGeo('m_wolf_snout', () => new THREE.ConeGeometry(0.23, 0.62, 7)), mainMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.02, 0.88);
    body.add(snout);

    const earGeo = getCachedGeo('m_wolf_ear', () => new THREE.ConeGeometry(0.07, 0.26, 5));
    [-0.14, 0.14].forEach((ex) => {
      const ear = new THREE.Mesh(earGeo, accentMat);
      ear.position.set(ex, 1.24, 0.65);
      ear.rotation.z = ex < 0 ? 0.25 : -0.25;
      body.add(ear);
    });

    const tailGeo = getCachedGeo('m_wolf_tail', () => {
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.78, -0.72),
        new THREE.Vector3(0, 0.95, -1.05),
        new THREE.Vector3(0, 1.15, -1.28),
      ]);
      return new THREE.TubeGeometry(tailCurve, 6, 0.055, 6, false);
    });
    const tail = new THREE.Mesh(tailGeo, accentMat);
    body.add(tail);

    const wolfEyeGeo = getCachedGeo('m_sph:0.052', () => new THREE.SphereGeometry(0.052));
    const e1 = new THREE.Mesh(wolfEyeGeo, eyeMat);
    e1.position.set(-0.11, 1.09, 0.88);
    const e2 = e1.clone();
    e2.position.x = 0.11;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    const legGeo = getCachedGeo('m_wolf_leg', () => new THREE.CylinderGeometry(0.085, 0.055, 0.62, 8));
    leftLimb = new THREE.Mesh(legGeo, accentMat);
    leftLimb.position.set(-0.24, 0.31, 0.45);
    rightLimb = new THREE.Mesh(legGeo, accentMat);
    rightLimb.position.set(0.24, 0.31, 0.45);
    const bl = new THREE.Mesh(legGeo, accentMat);
    bl.position.set(-0.24, 0.31, -0.45);
    const br = new THREE.Mesh(legGeo, accentMat);
    br.position.set(0.24, 0.31, -0.45);
    body.add(leftLimb, rightLimb, bl, br);
  } else if (kind === 'wyvern' || kind === 'seraph') {
    const s = isBoss ? 1.75 : 1.0;
    const torso = new THREE.Mesh(
      getCachedGeo(`m_wyv_torso:${s}`, () => new THREE.CylinderGeometry(0.32 * s, 0.22 * s, 1.1 * s, 10)),
      mainMat
    );
    torso.position.y = 1.45 * s;
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Mesh(
      getCachedGeo(`m_rock:${0.26 * s}:1:5`, () => createRoughRockGeometry(0.26 * s, 1, 5)),
      mainMat
    );
    head.position.set(0, 2.15 * s, 0.14 * s);
    body.add(head);

    const hornGeo = getCachedGeo(`m_wyv_horn:${s}`, () => new THREE.ConeGeometry(0.06 * s, 0.4 * s, 6));
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, accentMat);
      horn.position.set(side * 0.18 * s, 2.42 * s, 0.05 * s);
      horn.rotation.z = -side * 0.45;
      body.add(horn);
    });

    const wyvEyeGeo = getCachedGeo(`m_sph:${0.055 * s}`, () => new THREE.SphereGeometry(0.055 * s));
    const e1 = new THREE.Mesh(wyvEyeGeo, eyeMat);
    e1.position.set(-0.1 * s, 2.18 * s, 0.34 * s);
    const e2 = e1.clone();
    e2.position.x = 0.1 * s;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 1.78 * s, -0.18 * s);
    body.add(wingsGroup);
    const wingGeo = getCachedGeo(`m_wyv_wing:${s}`, () => createScallopedWingGeometry(1.55 * s, 1.05 * s));
    const leatherMat = getCachedMat(`m_leather:${palette.main}`, () =>
      new THREE.MeshStandardMaterial({
        color: palette.main,
        roughness: 0.72,
        metalness: 0.2,
        bumpMap: shared.stone.bumpMap,
        bumpScale: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const wingL = new THREE.Mesh(wingGeo, leatherMat);
    wingL.scale.x = -1;
    wingL.position.x = -0.2 * s;
    const wingR = new THREE.Mesh(wingGeo, leatherMat);
    wingR.position.x = 0.2 * s;
    leftLimb = wingL;
    rightLimb = wingR;
    wingsGroup.add(wingL, wingR);
  } else if (kind === 'hydra') {
    const baseBody = new THREE.Mesh(
      getCachedGeo('m_rock:1.25:1:14', () => createRoughRockGeometry(1.25, 1, 14)),
      mainMat
    );
    baseBody.position.y = 1.15;
    baseBody.scale.set(1.2, 0.9, 1.45);
    baseBody.castShadow = true;
    body.add(baseBody);

    const headGeo = getCachedGeo('m_hydra_head', () => new THREE.ConeGeometry(0.36, 0.85, 7));
    const hydraEyeGeo = getCachedGeo('m_sph:0.08', () => new THREE.SphereGeometry(0.08));
    [-0.72, 0, 0.72].forEach((ox, idx) => {
      const neckGeo = getCachedGeo(`m_hydra_neck:${idx}`, () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(ox * 0.4, 1.6, 0.4),
          new THREE.Vector3(ox * 0.9, 2.5 + (idx === 1 ? 0.35 : 0), 0.75),
          new THREE.Vector3(ox, 3.25 + (idx === 1 ? 0.45 : 0), 1.15),
        ]);
        return new THREE.TubeGeometry(curve, 10, 0.22, 8, false);
      });
      const neck = new THREE.Mesh(neckGeo, mainMat);
      neck.castShadow = true;
      body.add(neck);

      const h = new THREE.Mesh(headGeo, accentMat);
      h.rotation.x = Math.PI / 2;
      h.position.set(ox, 3.28 + (idx === 1 ? 0.45 : 0), 1.35);
      body.add(h);
      const e = new THREE.Mesh(hydraEyeGeo, eyeMat);
      e.position.set(ox, 3.4 + (idx === 1 ? 0.45 : 0), 1.55);
      body.add(e);
      eyeMeshes.push(e);
    });

    const hydraLimbGeo = getCachedGeo('m_hydra_limb', () => new THREE.CylinderGeometry(0.24, 0.3, 0.95, 7));
    leftLimb = new THREE.Mesh(hydraLimbGeo, accentMat);
    leftLimb.position.set(-0.95, 0.48, 0.4);
    rightLimb = new THREE.Mesh(hydraLimbGeo, accentMat);
    rightLimb.position.set(0.95, 0.48, 0.4);
    body.add(leftLimb, rightLimb);
  } else {
    // Organic Humanoid / Undead Sovereign / Demon / Witch / Goblin Raider (cached geometries)
    const s = isBoss ? 1.85 : 1.0;
    const legGeo = getCachedGeo(`m_hum_leg:${s}`, () => new THREE.CylinderGeometry(0.11 * s, 0.08 * s, 0.78 * s, 8));
    [-0.18 * s, 0.18 * s].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, accentMat);
      leg.position.set(lx, 0.39 * s, 0);
      leg.castShadow = true;
      body.add(leg);
    });

    const torso = new THREE.Mesh(
      getCachedGeo(`m_hum_torso:${s}`, () => new THREE.CylinderGeometry(0.38 * s, 0.24 * s, 0.88 * s, 10)),
      mainMat
    );
    torso.position.y = 1.15 * s;
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Mesh(
      getCachedGeo(`m_rock:${0.24 * s}:1:19`, () => createRoughRockGeometry(0.24 * s, 1, 19)),
      mainMat
    );
    head.position.y = 1.78 * s;
    head.castShadow = true;
    body.add(head);

    const eyeGeo = getCachedGeo(`m_sph:${0.055 * s}`, () => new THREE.SphereGeometry(0.055 * s));
    const e1 = new THREE.Mesh(eyeGeo, eyeMat);
    e1.position.set(-0.09 * s, 1.8 * s, 0.2 * s);
    const e2 = e1.clone();
    e2.position.x = 0.09 * s;
    body.add(e1, e2);
    eyeMeshes.push(e1, e2);

    if (isBoss || kind === 'demon' || kind === 'sovereign') {
      const halo = new THREE.Mesh(
        getCachedGeo(`m_hum_halo:${s}`, () => new THREE.TorusGeometry(0.55 * s, 0.042 * s, 8, 22)),
        accentMat
      );
      halo.position.set(0, 1.85 * s, -0.35 * s);
      body.add(halo);

      const hornGeo = getCachedGeo(`m_hum_horn:${s}`, () => new THREE.ConeGeometry(0.085 * s, 0.56 * s, 7));
      const hornL = new THREE.Mesh(hornGeo, accentMat);
      hornL.position.set(-0.26 * s, 2.08 * s, 0);
      hornL.rotation.z = 0.48;
      const hornR = hornL.clone();
      hornR.position.x = 0.26 * s;
      hornR.rotation.z = -0.48;
      body.add(hornL, hornR);
    }

    const armGeo = getCachedGeo(`m_hum_arm:${s}`, () => new THREE.CylinderGeometry(0.11 * s, 0.085 * s, 0.88 * s, 8));
    leftLimb = new THREE.Mesh(armGeo, mainMat);
    leftLimb.position.set(-0.52 * s, 1.15 * s, 0);
    leftLimb.castShadow = true;
    rightLimb = new THREE.Mesh(armGeo, mainMat);
    rightLimb.position.set(0.52 * s, 1.15 * s, 0);
    rightLimb.castShadow = true;

    if (kind === 'sovereign' || kind === 'skeleton' || kind === 'goblin' || kind === 'demon') {
      const weapon = new THREE.Mesh(
        getCachedGeo(`m_hum_sword:${s}`, () => createSculptedSwordGeometry(1.45 * s, 0.14 * s)),
        accentMat
      );
      weapon.position.set(0, -0.45 * s, 0.25 * s);
      weapon.rotation.x = Math.PI / 2 - 0.3;
      rightLimb.add(weapon);
    }
    body.add(leftLimb, rightLimb);
  }

  let enrageAura: THREE.Mesh | undefined;
  if (isBoss || isMiniBoss) {
    const auraGeo = getCachedGeo(`m_enrage_ring:${isBoss ? 1 : 0}`, () =>
      new THREE.RingGeometry(1.1 * (isBoss ? 1.55 : 1.0), 1.38 * (isBoss ? 1.55 : 1.0), 36)
    );
    const auraMat = isBoss
      ? new THREE.MeshBasicMaterial({
          color: 0xdc2626,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        })
      : getCachedMat('m_aura_miniboss', () =>
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
          })
        );
    enrageAura = new THREE.Mesh(auraGeo, auraMat);
    enrageAura.rotation.x = -Math.PI / 2;
    enrageAura.position.y = 0.06;
    enrageAura.visible = isMiniBoss;
    root.add(enrageAura);
  }

  return {
    root,
    body,
    leftLimb,
    rightLimb,
    wingsGroup,
    eyeMeshes,
    enrageAura,
    mainMaterial: mainMat,
    accentMaterial: accentMat,
    wingMaterial,
    coreMaterial,
    bladeMaterial,
    isBoss,
  };
}

export function animateMonsterRig(
  rig: MonsterMeshRig,
  isMoving: boolean,
  attackAnimTimer: number,
  telegraphTimer: number,
  enraged: boolean,
  elapsed: number,
  dt: number,
  kind: string
) {
  const alpha = 1 - Math.exp(-14 * dt);

  if (telegraphTimer > 0) {
    // Clear attack windup: lean back & raise weapon/limbs high before strike
    const pulse = Math.sin(elapsed * 22) * 0.08;
    rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, -0.22 + pulse, alpha);
    rig.body.position.y = THREE.MathUtils.lerp(rig.body.position.y, 0.14, alpha);
    rig.rightLimb.rotation.x = THREE.MathUtils.lerp(rig.rightLimb.rotation.x, -2.15, alpha);
    rig.leftLimb.rotation.x = THREE.MathUtils.lerp(rig.leftLimb.rotation.x, -1.55, alpha);
    if (rig.wingsGroup) {
      rig.wingsGroup.rotation.z = Math.sin(elapsed * 16) * 0.22;
    }
    return;
  }

  if (attackAnimTimer > 0) {
    // Crisp forward cleave / lunge
    const p = 1 - Math.min(1, attackAnimTimer / 0.44);
    const slam = Math.sin(p * Math.PI);
    rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, 0.28 * slam, alpha);
    rig.rightLimb.rotation.x = THREE.MathUtils.lerp(rig.rightLimb.rotation.x, -1.9 + p * 2.85, alpha);
    rig.leftLimb.rotation.x = THREE.MathUtils.lerp(rig.leftLimb.rotation.x, -0.6 + p * 1.1, alpha);
    if (rig.wingsGroup) {
      rig.wingsGroup.rotation.x = 0.22 * slam;
    }
    return;
  }

  if (isMoving) {
    const strideFreq = kind === 'wolf' || kind === 'stalker' ? 11.5 : rig.isBoss ? 5.8 : 8.2;
    const swing = Math.sin(elapsed * strideFreq);
    rig.body.position.y = Math.abs(swing) * (rig.isBoss ? 0.11 : 0.08);
    rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, 0.09, alpha);
    rig.leftLimb.rotation.x = swing * 0.48;
    rig.rightLimb.rotation.x = -swing * 0.48;
  } else {
    const breath = Math.sin(elapsed * 2.6);
    rig.body.position.y = THREE.MathUtils.lerp(rig.body.position.y, breath * 0.04, alpha);
    rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, 0, alpha);
    rig.leftLimb.rotation.x = THREE.MathUtils.lerp(rig.leftLimb.rotation.x, breath * 0.06, alpha);
    rig.rightLimb.rotation.x = THREE.MathUtils.lerp(rig.rightLimb.rotation.x, -breath * 0.06, alpha);
  }

  if (rig.wingsGroup) {
    const flapSpeed = enraged ? 9.5 : 4.2;
    const flap = Math.sin(elapsed * flapSpeed) * (enraged ? 0.25 : 0.12);
    rig.wingsGroup.rotation.x = THREE.MathUtils.lerp(rig.wingsGroup.rotation.x, 0.1 + flap, alpha);
  }
}
