import * as THREE from 'three';
import { MAP_DEFINITIONS } from '../data/gameData';
import { disposeObject3D } from './disposeUtils';
import { createPbrTextureSet, getSoftGlowParticleTexture } from './textures';

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface AnimatedEnvHandle {
  update: (elapsed: number, dt: number) => void;
  poisonZones: { x: number; z: number; radius: number }[];
  lavaZones: { x: number; z: number; radius: number }[];
  hasIceFloor: boolean;
  colliders: ObstacleCollider[];
  dispose: () => void;
}

function addTorch(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  enablePointLight: boolean,
  flames: THREE.Mesh[],
  lights: THREE.PointLight[]
) {
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.36, metalness: 0.85 });
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, y, 8), ironMat);
  stand.position.set(x, y * 0.5, z);
  stand.castShadow = true;
  group.add(stand);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.14, 0.28, 8), ironMat);
  bowl.position.set(x, y + 0.12, z);
  group.add(bowl);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.6, 7),
    new THREE.MeshBasicMaterial({ color: colorHex })
  );
  flame.position.set(x, y + 0.44, z);
  group.add(flame);
  flames.push(flame);

  if (enablePointLight) {
    const pt = new THREE.PointLight(colorHex, 4.4, 19, 1.5);
    pt.position.set(x, y + 0.78, z);
    group.add(pt);
    lights.push(pt);
  }
}

function addAmbientParticles(
  group: THREE.Group,
  count: number,
  radius: number,
  maxHeight: number,
  colorHex: number,
  size: number
): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = 0.4 + Math.random() * maxHeight;
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    map: getSoftGlowParticleTexture(),
    size: size * 1.9,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  group.add(pts);
  return pts;
}

function buildCarvedPillar(
  group: THREE.Group,
  x: number,
  z: number,
  height: number,
  radius: number,
  stoneMat: THREE.Material,
  trimMat: THREE.Material
) {
  const pillar = new THREE.Group();
  pillar.position.set(x, 0, z);

  // Octagonal stepped plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.45, radius * 1.65, 0.55, 8), stoneMat);
  plinth.position.y = 0.275;
  plinth.receiveShadow = true;
  pillar.add(plinth);

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.15, 0.12, 8, 16), trimMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.6;
  pillar.add(baseRing);

  // Fluted stone shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 1.04, height - 1.1, 12), stoneMat);
  shaft.position.y = 0.55 + (height - 1.1) * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  pillar.add(shaft);

  // Carved ring & flared capital
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.98, 0.1, 8, 16), trimMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.y = height - 0.65;
  pillar.add(neckRing);

  const capital = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.55, radius * 0.95, 0.6, 8), stoneMat);
  capital.position.y = height - 0.3;
  capital.castShadow = true;
  pillar.add(capital);

  group.add(pillar);
}

function buildCathedralRuinedArch(
  group: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  stoneMat: THREE.Material,
  trimMat: THREE.Material,
  glassColorHex: number,
  ruined = true,
  stainedGlassMats?: THREE.MeshPhysicalMaterial[]
) {
  const arch = new THREE.Group();
  arch.position.set(x, 0, z);
  arch.rotation.y = rotY;

  buildCarvedPillar(arch, -2.2, 0, 6.4, 0.58, stoneMat, trimMat);
  buildCarvedPillar(arch, 2.2, 0, 6.4, 0.58, stoneMat, trimMat);

  // Pointed Gothic Arch Span
  const leftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.2, 6.3, 0),
    new THREE.Vector3(-1.45, 7.9, 0),
    new THREE.Vector3(0, 8.85, 0),
  ]);
  const rightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.2, 6.3, 0),
    new THREE.Vector3(1.45, 7.9, 0),
    new THREE.Vector3(0, 8.85, 0),
  ]);
  const leftArch = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, 10, 0.34, 8, false), stoneMat);
  const rightArch = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, 10, 0.34, 8, false), stoneMat);
  leftArch.castShadow = true;
  rightArch.castShadow = true;
  arch.add(leftArch, rightArch);

  // Broken stained-glass cathedral window shards inside the arch!
  const shardMat = new THREE.MeshPhysicalMaterial({
    color: glassColorHex,
    emissive: new THREE.Color(glassColorHex),
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.64,
    side: THREE.DoubleSide,
  });
  if (stainedGlassMats) stainedGlassMats.push(shardMat);

  const shardCount = ruined ? 5 : 8;
  for (let i = 0; i < shardCount; i++) {
    const sx = -1.35 + (i / shardCount) * 2.7;
    const h = 1.4 + ((i * 19) % 5) * 0.55;
    const shardShape = new THREE.Shape();
    shardShape.moveTo(-0.22, 0);
    shardShape.lineTo(0.24, 0);
    shardShape.lineTo(0.08, h);
    shardShape.lineTo(-0.18, h * 0.72);
    shardShape.closePath();

    const shard = new THREE.Mesh(new THREE.ShapeGeometry(shardShape), shardMat);
    shard.position.set(sx, 2.5 + (i % 2) * 2.3, 0);
    shard.rotation.z = ((i % 3) - 1) * 0.12;
    arch.add(shard);
  }

  group.add(arch);
}

function addAetherCrystalCluster(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  colorHex: number,
  enableLight: boolean,
  crystals: THREE.Mesh[],
  lights: THREE.PointLight[]
) {
  const cluster = new THREE.Group();
  cluster.position.set(x, y, z);
  const cMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: 1.35,
    roughness: 0.12,
    metalness: 0.25,
    clearcoat: 1.0,
  });

  const shards = [
    { px: 0, py: 0.8, pz: 0, rx: 0, rz: 0, sx: 0.42, sy: 1.45 },
    { px: -0.35, py: 0.48, pz: 0.18, rx: 0.25, rz: 0.42, sx: 0.28, sy: 0.95 },
    { px: 0.34, py: 0.52, pz: -0.16, rx: -0.22, rz: -0.38, sx: 0.26, sy: 1.05 },
  ];
  shards.forEach((s) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.62 * scale, 0), cMat);
    m.position.set(s.px * scale, s.py * scale, s.pz * scale);
    m.scale.set(s.sx, s.sy, s.sx);
    m.rotation.set(s.rx, 0, s.rz);
    cluster.add(m);
    crystals.push(m);
  });

  if (enableLight) {
    const pt = new THREE.PointLight(colorHex, 3.6 * scale, 16, 1.6);
    pt.position.set(0, 1.2 * scale, 0);
    cluster.add(pt);
    lights.push(pt);
  }
  group.add(cluster);
}

function addFloatingGothicCitadel(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  stoneMat: THREE.Material,
  crystalColor: number
): THREE.Group {
  const island = new THREE.Group();
  island.position.set(x, y, z);
  island.scale.setScalar(scale);

  // Inverted craggy stone spire base
  const rockUnder = new THREE.Mesh(new THREE.ConeGeometry(5.5, 9.5, 7), stoneMat);
  rockUnder.rotation.x = Math.PI;
  rockUnder.position.y = -4.6;
  island.add(rockUnder);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.2, 0.9, 8), stoneMat);
  deck.position.y = 0.2;
  island.add(deck);

  // Central gothic cathedral keep & flanking turrets
  const keep = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 6.2, 8), stoneMat);
  keep.position.y = 3.5;
  island.add(keep);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.2, 8), stoneMat);
  spire.position.y = 8.6;
  island.add(spire);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const tx = Math.cos(a) * 3.4;
    const tz = Math.sin(a) * 3.4;
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 4.6, 6), stoneMat);
    turret.position.set(tx, 2.5, tz);
    island.add(turret);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.1, 6), stoneMat);
    roof.position.set(tx, 5.8, tz);
    island.add(roof);
  }

  // Aetherial blue levitation crystal underneath the floating island
  const levCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.4, 0),
    new THREE.MeshStandardMaterial({
      color: crystalColor,
      emissive: new THREE.Color(crystalColor),
      emissiveIntensity: 1.6,
      roughness: 0.15,
    })
  );
  levCrystal.scale.set(0.8, 1.8, 0.8);
  levCrystal.position.y = -10.2;
  island.add(levCrystal);

  group.add(island);
  return island;
}

export function buildLobbyEnvironment(
  scene: THREE.Scene,
  maxAnisotropy: number,
  shadowsAndFog: boolean,
  isSoftwareGl: boolean
): AnimatedEnvHandle {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  scene.background = new THREE.Color(0x0f1422);
  scene.fog = shadowsAndFog ? new THREE.FogExp2(0x0f1422, 0.013) : null;

  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x3b2f2f, 0.85);
  envGroup.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe0b2, 1.9);
  sun.position.set(18, 30, 18);
  sun.castShadow = shadowsAndFog && !isSoftwareGl;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  envGroup.add(sun);

  // Contrasting Rim Backlight so hero silhouette & armor edges gleam
  const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.05);
  rimLight.position.set(-20, 14, -22);
  envGroup.add(rimLight);

  const cobblePbr = createPbrTextureSet('#323846', '#4b5563', 'cobble', maxAnisotropy, 16);
  const stonePbr = createPbrTextureSet('#3e4454', '#1f2937', 'cobble', maxAnisotropy, 4);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(42, 64),
    new THREE.MeshStandardMaterial({
      map: cobblePbr.map,
      bumpMap: cobblePbr.bumpMap,
      bumpScale: 0.055,
      roughnessMap: cobblePbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  envGroup.add(floor);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    bumpMap: stonePbr.bumpMap,
    bumpScale: 0.055,
    roughnessMap: stonePbr.roughnessMap,
    roughness: 0.84,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({ color: 0xc28f3d, roughness: 0.24, metalness: 0.88, clearcoat: 0.3 });

  const colliders: ObstacleCollider[] = [];
  const flames: THREE.Mesh[] = [];
  const lights: THREE.PointLight[] = [];
  const crystals: THREE.Mesh[] = [];
  const floatingCitadels: THREE.Group[] = [];

  // Gothic Cathedral Ruin Arches & Carved Pillars around Courtyard
  const pillarCount = 16;
  const wallRadius = 24.5;
  for (let i = 0; i < pillarCount; i++) {
    const angle = (i / pillarCount) * Math.PI * 2;
    const wx = Math.cos(angle) * wallRadius;
    const wz = Math.sin(angle) * wallRadius;

    if (i % 4 === 0) {
      buildCathedralRuinedArch(envGroup, wx, wz, -angle + Math.PI / 2, stoneMat, trimMat, 0x38bdf8, true);
      colliders.push({ x: wx, z: wz, radius: 2.3, height: 8 });
    } else {
      buildCarvedPillar(envGroup, wx, wz, 5.8 + (i % 2) * 0.9, 0.72, stoneMat, trimMat);
      colliders.push({ x: wx, z: wz, radius: 1.35, height: 6.5 });
      if (i % 2 === 1) {
        addAetherCrystalCluster(
          envGroup,
          Math.cos(angle) * (wallRadius - 2.3),
          0,
          Math.sin(angle) * (wallRadius - 2.3),
          0.75,
          0x38bdf8,
          !isSoftwareGl && i < 6,
          crystals,
          lights
        );
      }
    }
  }

  // Floating Gothic Citadels in the distant sky!
  floatingCitadels.push(addFloatingGothicCitadel(envGroup, -36, 17, -42, 1.35, stoneMat, 0x38bdf8));
  floatingCitadels.push(addFloatingGothicCitadel(envGroup, 40, 21, -38, 1.5, stoneMat, 0x60a5fa));
  floatingCitadels.push(addFloatingGothicCitadel(envGroup, 0, 25, -56, 1.75, stoneMat, 0x818cf8));

  // Central Royal Mosaic Dais
  const daisRing = new THREE.Mesh(
    new THREE.RingGeometry(4.3, 4.78, 48),
    new THREE.MeshStandardMaterial({ color: 0xd9a044, metalness: 0.85, roughness: 0.22, side: THREE.DoubleSide })
  );
  daisRing.rotation.x = -Math.PI / 2;
  daisRing.position.y = 0.03;
  envGroup.add(daisRing);

  // Blacksmith Forge Station (x = -11, z = -7)
  const forgeGroup = new THREE.Group();
  forgeGroup.position.set(-11, 0, -7);
  forgeGroup.rotation.y = 0.55;
  envGroup.add(forgeGroup);
  colliders.push({ x: -11, z: -7, radius: 2.8, height: 3.2 });

  const forgeBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 0.35, 8), stoneMat);
  forgeBase.position.y = 0.175;
  forgeBase.receiveShadow = true;
  forgeGroup.add(forgeBase);

  const furnace = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.8, 7), stoneMat);
  furnace.position.set(-0.95, 1.55, -0.5);
  furnace.castShadow = true;
  forgeGroup.add(furnace);

  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 1.8, 8), stoneMat);
  chimney.position.set(-0.95, 3.6, -0.5);
  forgeGroup.add(chimney);

  const embers = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 2.0 })
  );
  embers.position.set(-0.95, 0.92, 0.22);
  embers.scale.set(1.2, 0.7, 0.7);
  forgeGroup.add(embers);

  const anvilMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.88, roughness: 0.22 });
  const anvilBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.56, 6), anvilMat);
  anvilBase.position.set(1.05, 0.61, 0.45);
  anvilBase.castShadow = true;
  const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 8), anvilMat);
  anvilHorn.rotation.z = -Math.PI / 2;
  anvilHorn.position.set(1.45, 0.76, 0.45);
  forgeGroup.add(anvilBase, anvilHorn);

  // Ancient Carved Mystic Gacha Altar (x = 11, z = -7)
  const altarGroup = new THREE.Group();
  altarGroup.position.set(11, 0, -7);
  envGroup.add(altarGroup);
  colliders.push({ x: 11, z: -7, radius: 2.9, height: 4.0 });

  const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.4, 0.35, 8), stoneMat);
  dais1.position.y = 0.175;
  dais1.receiveShadow = true;
  const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.38, 8), stoneMat);
  dais2.position.y = 0.54;
  altarGroup.add(dais1, dais2);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    buildCarvedPillar(altarGroup, Math.cos(a) * 1.9, Math.sin(a) * 1.9, 2.4, 0.24, stoneMat, trimMat);
  }

  const altarRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 8, 32), trimMat);
  altarRing.position.y = 2.45;
  altarGroup.add(altarRing);

  const mysticCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.72, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 1.55,
      metalness: 0.35,
      roughness: 0.12,
      clearcoat: 1.0,
    })
  );
  mysticCrystal.position.y = 2.45;
  altarGroup.add(mysticCrystal);

  if (!isSoftwareGl) {
    const forgeLight = new THREE.PointLight(0xf97316, 4.5, 14, 1.6);
    forgeLight.position.set(-10.5, 1.6, -5.8);
    envGroup.add(forgeLight);
    lights.push(forgeLight);

    const altarLight = new THREE.PointLight(0xa855f7, 4.4, 16, 1.6);
    altarLight.position.set(11, 2.6, -7);
    envGroup.add(altarLight);
    lights.push(altarLight);
  }

  const torchCoords: [number, number][] = [
    [-7, -11],
    [7, -11],
    [-14, 2],
    [14, 2],
    [-7, 11],
    [7, 11],
  ];
  torchCoords.forEach(([tx, tz], idx) => {
    addTorch(envGroup, tx, 2.35, tz, 0xfb923c, idx < 4 && !isSoftwareGl, flames, lights);
  });

  const dustMotes = addAmbientParticles(envGroup, 160, 24, 7, 0xfde68a, 0.095);
  const lobbyEmbers = addAmbientParticles(envGroup, 80, 14, 6, 0xfb923c, 0.11);

  // Practice Arena Ring on right courtyard flank for the 2 Training Dummies
  const trainingRing = new THREE.Mesh(
    new THREE.RingGeometry(4.5, 4.82, 48),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  trainingRing.rotation.x = -Math.PI / 2;
  trainingRing.position.set(10.6, 0.03, 5.2);
  envGroup.add(trainingRing);

  return {
    poisonZones: [],
    lavaZones: [],
    hasIceFloor: false,
    colliders,
    update: (elapsed: number, dt: number) => {
      mysticCrystal.rotation.y = elapsed * 1.1;
      mysticCrystal.position.y = 2.45 + Math.sin(elapsed * 2.1) * 0.2;
      altarRing.rotation.x = elapsed * 0.65;
      altarRing.rotation.y = elapsed * 0.45;
      dustMotes.rotation.y += dt * 0.04;

      const emberPos = lobbyEmbers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < emberPos.count; i++) {
        let y = emberPos.getY(i) + dt * 0.85;
        if (y > 6.5) y = 0.4;
        emberPos.setY(i, y);
      }
      emberPos.needsUpdate = true;
      lobbyEmbers.rotation.y -= dt * 0.06;

      floatingCitadels.forEach((isl, idx) => {
        isl.position.y += Math.sin(elapsed * 0.65 + idx * 1.7) * 0.008;
      });
      flames.forEach((f, i) => {
        const s = 0.88 + Math.sin(elapsed * 13 + i * 1.7) * 0.18;
        f.scale.set(1, s, 1);
      });
      lights.forEach((l, i) => {
        l.intensity = 3.2 + Math.sin(elapsed * 15 + i * 2.3) * 0.65;
      });
    },
    dispose: () => {
      scene.remove(envGroup);
      disposeObject3D(envGroup);
    },
  };
}

export function buildBattleMapEnvironment(
  scene: THREE.Scene,
  mapId: number,
  maxAnisotropy: number,
  shadowsAndFog: boolean,
  isSoftwareGl: boolean
): AnimatedEnvHandle {
  const mapDef = MAP_DEFINITIONS.find((m) => m.id === mapId) || MAP_DEFINITIONS[0];
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  scene.background = new THREE.Color(mapDef.skyHex);
  scene.fog = shadowsAndFog ? new THREE.FogExp2(mapDef.fogHex, mapDef.fogDensity) : null;

  const hemi = new THREE.HemisphereLight(mapDef.ambientHex, 0x1c1917, 0.82);
  envGroup.add(hemi);

  const sun = new THREE.DirectionalLight(mapDef.sunHex, mapDef.sunIntensity);
  sun.position.set(26, 44, 24);
  sun.castShadow = shadowsAndFog && !isSoftwareGl;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -56;
  sun.shadow.camera.right = 56;
  sun.shadow.camera.top = 56;
  sun.shadow.camera.bottom = -56;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  envGroup.add(sun);

  // Contrasting Rim Backlight tuned per biome
  const rimColors: Record<number, number> = {
    1: 0xfef08a,
    2: 0x38bdf8,
    3: 0x7dd3fc,
    4: 0xa855f7,
    5: 0xfb7185,
    6: 0x2dd4bf,
    7: 0xf97316,
    8: 0xef4444,
  };
  const rimLight = new THREE.DirectionalLight(rimColors[mapId] || 0x7dd3fc, mapId >= 6 ? 1.25 : 0.95);
  rimLight.position.set(-28, 18, -32);
  envGroup.add(rimLight);

  const patternMap: Record<number, 'grass' | 'arcane' | 'ice' | 'crypt' | 'swamp' | 'abyss' | 'volcanic' | 'cathedral'> = {
    1: 'grass',
    2: 'arcane',
    3: 'ice',
    4: 'crypt',
    5: 'swamp',
    6: 'abyss',
    7: 'volcanic',
    8: 'cathedral',
  };
  const groundPbr = createPbrTextureSet(
    mapDef.groundColor,
    mapDef.groundAccent,
    patternMap[mapId] || 'grass',
    maxAnisotropy,
    26
  );

  const groundEmissiveColors: Record<number, number> = {
    2: 0x0ea5e9,
    3: 0x38bdf8,
    6: 0x14b8a6,
    7: 0xf97316,
    8: 0xff4500,
  };
  const groundEmissiveIntensity: Record<number, number> = {
    2: 0.65,
    3: 0.38,
    6: 0.95,
    7: 1.45,
    8: 1.55,
  };

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300),
    new THREE.MeshStandardMaterial({
      map: groundPbr.map,
      bumpMap: groundPbr.bumpMap,
      bumpScale: 0.06,
      roughnessMap: groundPbr.roughnessMap,
      emissiveMap: groundPbr.emissiveMap,
      emissive: new THREE.Color(groundEmissiveColors[mapId] || 0x000000),
      emissiveIntensity: groundEmissiveIntensity[mapId] || 0,
      roughness: mapId === 3 ? 0.22 : mapId === 6 ? 0.42 : 0.88,
      metalness: mapId === 3 ? 0.28 : mapId === 2 || mapId === 6 || mapId === 7 || mapId === 8 ? 0.24 : 0.06,
      envMapIntensity: mapId === 3 ? 1.35 : 1.0,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  envGroup.add(ground);

  const boundaryColors: Record<number, number> = {
    1: 0xd9a044,
    2: 0x38bdf8,
    3: 0x7dd3fc,
    4: 0x94a3b8,
    5: 0xdc2626,
    6: 0x2dd4bf,
    7: 0xf97316,
    8: 0xa855f7,
  };
  const arenaBoundary = new THREE.Mesh(
    new THREE.RingGeometry(51.4, 52.3, 80),
    new THREE.MeshBasicMaterial({
      color: boundaryColors[mapId] || 0xd9a044,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    })
  );
  arenaBoundary.rotation.x = -Math.PI / 2;
  arenaBoundary.position.y = 0.03;
  envGroup.add(arenaBoundary);

  const flames: THREE.Mesh[] = [];
  const lights: THREE.PointLight[] = [];
  const floatCrystals: THREE.Mesh[] = [];
  const floatingCitadels: THREE.Group[] = [];
  const poisonZones: { x: number; z: number; radius: number }[] = [];
  const poisonMeshes: THREE.Mesh[] = [];
  const lavaZones: { x: number; z: number; radius: number }[] = [];
  const lavaMeshes: THREE.Mesh[] = [];
  const colliders: ObstacleCollider[] = [];
  const stainedGlassMats: THREE.MeshPhysicalMaterial[] = [];
  let lightningLight: THREE.PointLight | null = null;
  let ambientMotes: THREE.Points | null = null;

  const stonePbr = createPbrTextureSet('#334155', '#1e293b', 'cobble', maxAnisotropy, 4);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    bumpMap: stonePbr.bumpMap,
    bumpScale: 0.055,
    roughnessMap: stonePbr.roughnessMap,
    roughness: 0.82,
    metalness: 0.18,
    envMapIntensity: 0.95,
  });

  if (mapId === 1) {
    // Sunlit Vale: Expanded 52m forest glade + mossy ruin flanking landmarks
    const barkPbr = createPbrTextureSet('#4a3525', '#2a1c12', 'bark', maxAnisotropy, 3);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkPbr.map,
      bumpMap: barkPbr.bumpMap,
      bumpScale: 0.06,
      roughness: 0.92,
    });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x2d6a31, roughness: 0.8 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3b843b, roughness: 0.78 });

    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * Math.PI * 2 + (i % 2) * 0.07;
      const r = 53.5 + (i % 3) * 5.8;
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const sc = 0.95 + (i % 4) * 0.2;
      tree.scale.setScalar(sc);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 3.9, 8), trunkMat);
      trunk.position.y = 1.95;
      trunk.castShadow = true;
      tree.add(trunk);

      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.25, 1), leafMat1);
      c1.position.set(0, 4.4, 0);
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), leafMat2);
      c2.position.set(0.85, 5.25, 0.4);
      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), leafMat1);
      c3.position.set(-0.75, 5.0, -0.5);
      tree.add(c1, c2, c3);

      envGroup.add(tree);
      colliders.push({ x: tx, z: tz, radius: 1.5, height: 6 });

      if (i % 7 === 0) {
        addAetherCrystalCluster(envGroup, Math.cos(a) * 48, 0, Math.sin(a) * 48, 0.9, 0x38bdf8, !isSoftwareGl, floatCrystals, lights);
      }
    }
    [[-22, 6], [22, 6], [-24, -14], [24, -14]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 4.8, 0.65, stoneMat, trunkMat);
      colliders.push({ x: px, z: pz, radius: 1.15, height: 5 });
    });
    ambientMotes = addAmbientParticles(envGroup, 210, 48, 8, 0xfef08a, 0.1);
  } else if (mapId === 2) {
    // Aetherium Citadel
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.78 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = Math.cos(a) * 51.5;
      const pz = Math.sin(a) * 51.5;
      buildCarvedPillar(envGroup, px, pz, 7.2, 0.95, stoneMat, trimMat);
      colliders.push({ x: px, z: pz, radius: 1.5, height: 7.5 });

      addAetherCrystalCluster(envGroup, px, 7.4, pz, 1.15, 0x38bdf8, !isSoftwareGl && i < 4, floatCrystals, lights);
    }
    [[-24, 4], [24, 4], [-25, -16], [25, -16]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 5.8, 0.72, stoneMat, trimMat);
      colliders.push({ x: px, z: pz, radius: 1.25, height: 6 });
    });
    floatingCitadels.push(addFloatingGothicCitadel(envGroup, -58, 22, -62, 1.7, stoneMat, 0x38bdf8));
    floatingCitadels.push(addFloatingGothicCitadel(envGroup, 60, 25, -56, 1.8, stoneMat, 0x38bdf8));
    ambientMotes = addAmbientParticles(envGroup, 230, 48, 10, 0x7dd3fc, 0.11);
  } else if (mapId === 3) {
    // Frostpeak Sanctum (NEW): Jagged ice spires, frosted pillars, icy floor & falling snowstorm
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.35,
    });
    const frostStoneMat = new THREE.MeshStandardMaterial({
      map: stonePbr.map,
      bumpMap: stonePbr.bumpMap,
      bumpScale: 0.055,
      color: 0x94a3b8,
      roughness: 0.6,
      metalness: 0.25,
    });
    const frostTrim = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.2, metalness: 0.75 });

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 51.5 + (i % 3) * 3.5;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const h = 6.5 + (i % 4) * 2.4;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4 + (i % 3) * 0.45, h, 5), iceMat);
      spire.position.set(sx, h * 0.46, sz);
      spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
      spire.castShadow = true;
      envGroup.add(spire);
      colliders.push({ x: sx, z: sz, radius: 1.6, height: h });

      if (i % 4 === 0) {
        addAetherCrystalCluster(envGroup, Math.cos(a) * 47.5, 0, Math.sin(a) * 47.5, 1.05, 0x7dd3fc, !isSoftwareGl && i < 10, floatCrystals, lights);
      }
    }
    [[-22, 6], [22, 6], [-23, -15], [23, -15]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 6.2, 0.75, frostStoneMat, frostTrim);
      colliders.push({ x: px, z: pz, radius: 1.25, height: 6.4 });
    });
    ambientMotes = addAmbientParticles(envGroup, 420, 52, 15, 0xe0f2fe, 0.12);
  } else if (mapId === 4) {
    // Whispering Catacombs
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.45, metalness: 0.65 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = Math.cos(a) * 51;
      const pz = Math.sin(a) * 51;
      buildCathedralRuinedArch(envGroup, px, pz, -a + Math.PI / 2, stoneMat, trimMat, 0xa855f7, true);
      colliders.push({ x: px, z: pz, radius: 2.2, height: 8 });
      if (i % 2 === 0) {
        addTorch(envGroup, Math.cos(a) * 46.5, 2.6, Math.sin(a) * 46.5, 0xf97316, !isSoftwareGl && i < 6, flames, lights);
      }
    }
    [[-22, 8], [22, 8], [-22, -16], [22, -16]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 5.5, 0.7, stoneMat, trimMat);
      colliders.push({ x: px, z: pz, radius: 1.2, height: 6 });
    });
    ambientMotes = addAmbientParticles(envGroup, 200, 46, 6, 0x94a3b8, 0.1);
  } else if (mapId === 5) {
    // Crimson Swamp: Dead bark spires & 6 pulsing toxic poison pools
    const deadMat = new THREE.MeshStandardMaterial({ color: 0x2b181d, roughness: 0.92 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 52.5 + (i % 3) * 3.5;
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      const trunk = new THREE.Mesh(new THREE.ConeGeometry(1.0, 8.2, 6), deadMat);
      trunk.position.set(tx, 4.1, tz);
      trunk.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.15;
      envGroup.add(trunk);
      colliders.push({ x: tx, z: tz, radius: 1.25, height: 7 });
    }
    const pCoords: [number, number][] = [
      [-15, -16],
      [15, -14],
      [-17, 6],
      [17, 8],
      [-12, 24],
      [13, 22],
    ];
    pCoords.forEach(([px, pz]) => {
      poisonZones.push({ x: px, z: pz, radius: 3.8 });
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(3.8, 28),
        new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.34, depthWrite: false })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, 0.04, pz);
      envGroup.add(pool);
      poisonMeshes.push(pool);
    });
    ambientMotes = addAmbientParticles(envGroup, 220, 48, 7, 0xf43f5e, 0.11);
  } else if (mapId === 6) {
    // Sunken Abyssal Ruins (NEW): Bioluminescent teal coral, sunken temple arches & rising ocean bubbles
    const abyssStoneMat = new THREE.MeshStandardMaterial({
      map: stonePbr.map,
      bumpMap: stonePbr.bumpMap,
      bumpScale: 0.06,
      color: 0x0f3b4a,
      roughness: 0.52,
      metalness: 0.25,
    });
    const coralTrim = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x0d9488,
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.5,
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = Math.cos(a) * 51;
      const pz = Math.sin(a) * 51;
      buildCathedralRuinedArch(envGroup, px, pz, -a + Math.PI / 2, abyssStoneMat, coralTrim, 0x2dd4bf, true, stainedGlassMats);
      colliders.push({ x: px, z: pz, radius: 2.2, height: 8 });
      if (i % 2 === 1) {
        addAetherCrystalCluster(envGroup, Math.cos(a) * 47, 0, Math.sin(a) * 47, 1.1, 0x2dd4bf, !isSoftwareGl && i < 8, floatCrystals, lights);
      }
    }
    [[-21, 7], [21, 7], [-22, -16], [22, -16]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 6.2, 0.74, abyssStoneMat, coralTrim);
      colliders.push({ x: px, z: pz, radius: 1.25, height: 6.4 });
    });
    ambientMotes = addAmbientParticles(envGroup, 300, 50, 14, 0x5eead4, 0.12);
  } else if (mapId === 7) {
    // Ashen Forges of Volcanis (NEW): Obsidian forge monoliths, molten lava pools & rising fiery ash
    const basaltMat = new THREE.MeshStandardMaterial({
      map: stonePbr.map,
      bumpMap: stonePbr.bumpMap,
      bumpScale: 0.065,
      color: 0x1e1311,
      roughness: 0.65,
      metalness: 0.45,
    });
    const moltenTrim = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.7,
    });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const px = Math.cos(a) * 51.5;
      const pz = Math.sin(a) * 51.5;
      buildCarvedPillar(envGroup, px, pz, 7.6 + (i % 2) * 1.4, 0.9, basaltMat, moltenTrim);
      colliders.push({ x: px, z: pz, radius: 1.4, height: 8.5 });
      if (i % 3 === 0) {
        addTorch(envGroup, Math.cos(a) * 47, 2.7, Math.sin(a) * 47, 0xf97316, !isSoftwareGl && i < 9, flames, lights);
      }
    }
    [[-21, 9], [21, 9], [-21, -15], [21, -15]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 6.6, 0.78, basaltMat, moltenTrim);
      colliders.push({ x: px, z: pz, radius: 1.3, height: 7 });
    });
    const lCoords: [number, number][] = [
      [-16, -15],
      [16, -13],
      [-17, 5],
      [17, 7],
      [-12, 23],
      [13, 22],
    ];
    lCoords.forEach(([lx, lz]) => {
      lavaZones.push({ x: lx, z: lz, radius: 3.6 });
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(3.6, 28),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.52, depthWrite: false })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx, 0.04, lz);
      envGroup.add(pool);
      lavaMeshes.push(pool);
    });
    ambientMotes = addAmbientParticles(envGroup, 340, 48, 13, 0xfb923c, 0.13);
  } else if (mapId === 8) {
    // Obsidian Cathedral (Final Map): Grand 52m gothic cathedral nave, storm lightning & Malakor's domain
    const obsMat = new THREE.MeshStandardMaterial({
      map: stonePbr.map,
      bumpMap: stonePbr.bumpMap,
      bumpScale: 0.055,
      color: 0x1a1a2a,
      roughness: 0.42,
      metalness: 0.62,
      envMapIntensity: 1.15,
    });
    const goldTrim = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28, metalness: 0.85 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const px = Math.cos(a) * 51;
      const pz = Math.sin(a) * 51;
      buildCathedralRuinedArch(
        envGroup,
        px,
        pz,
        -a + Math.PI / 2,
        obsMat,
        goldTrim,
        i % 2 === 0 ? 0xef4444 : 0xa855f7,
        true,
        stainedGlassMats
      );
      colliders.push({ x: px, z: pz, radius: 2.2, height: 10 });

      if (i % 2 === 0) {
        addTorch(envGroup, Math.cos(a) * 46, 2.5, Math.sin(a) * 46, 0xfb923c, !isSoftwareGl && i < 8, flames, lights);
      }
    }
    [[-21, 10], [21, 10], [-21, -15], [21, -15]].forEach(([px, pz]) => {
      buildCarvedPillar(envGroup, px, pz, 7.6, 0.78, obsMat, goldTrim);
      colliders.push({ x: px, z: pz, radius: 1.3, height: 8 });
      addTorch(envGroup, px + (px < 0 ? 1.5 : -1.5), 2.4, pz, 0xef4444, false, flames, lights);
    });
    floatingCitadels.push(addFloatingGothicCitadel(envGroup, -62, 23, -64, 1.8, obsMat, 0xef4444));
    floatingCitadels.push(addFloatingGothicCitadel(envGroup, 60, 26, -60, 1.9, obsMat, 0xa855f7));
    lightningLight = new THREE.PointLight(0xc084fc, 0, 190, 1.0);
    lightningLight.position.set(0, 36, -15);
    envGroup.add(lightningLight);
    ambientMotes = addAmbientParticles(envGroup, 360, 48, 12, 0xfb923c, 0.13);
  }

  return {
    poisonZones,
    lavaZones,
    hasIceFloor: mapId === 3,
    colliders,
    update: (elapsed: number, dt: number) => {
      floatCrystals.forEach((c, idx) => {
        c.rotation.y = elapsed * 1.2 + idx;
      });
      floatingCitadels.forEach((isl, idx) => {
        isl.position.y += Math.sin(elapsed * 0.65 + idx * 1.9) * 0.009;
      });
      flames.forEach((f, i) => {
        f.scale.set(1, 0.9 + Math.sin(elapsed * 13 + i) * 0.18, 1);
      });
      lights.forEach((l, i) => {
        l.intensity = 3.2 + Math.sin(elapsed * 15 + i) * 0.6;
      });
      poisonMeshes.forEach((m, i) => {
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.22 + (Math.sin(elapsed * 2.5 + i) * 0.5 + 0.5) * 0.25;
      });
      lavaMeshes.forEach((m, i) => {
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.36 + (Math.sin(elapsed * 3.1 + i) * 0.5 + 0.5) * 0.32;
      });
      if (ambientMotes) {
        ambientMotes.rotation.y += dt * (mapId === 8 || mapId === 7 ? 0.12 : mapId === 3 ? 0.09 : 0.05);
        if (mapId === 8 || mapId === 7 || mapId === 6) {
          const speed = mapId === 6 ? 0.85 : 1.55;
          const pos = ambientMotes.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pos.count; i++) {
            let y = pos.getY(i) + dt * speed;
            if (y > 13) y = 0.4;
            pos.setY(i, y);
          }
          pos.needsUpdate = true;
        } else if (mapId === 3) {
          // Falling snowstorm in Frostpeak Sanctum
          const pos = ambientMotes.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pos.count; i++) {
            let y = pos.getY(i) - dt * 2.4;
            if (y < 0.2) y = 14.5;
            pos.setY(i, y);
          }
          pos.needsUpdate = true;
        }
      }
      if (lightningLight) {
        const pulse = Math.sin(elapsed * 1.7) * Math.sin(elapsed * 7.3);
        const isFlashing = pulse > 0.88;
        lightningLight.intensity = isFlashing ? 18 : 0;
        for (const gm of stainedGlassMats) {
          gm.emissiveIntensity = isFlashing ? 2.6 : 0.55;
        }
      }
    },
    dispose: () => {
      scene.remove(envGroup);
      disposeObject3D(envGroup);
    },
  };
}
