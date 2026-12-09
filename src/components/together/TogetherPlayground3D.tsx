import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Sparkles, Star } from 'lucide-react';
import * as THREE from 'three';
import {
  playCollectSfx,
  playJumpSfx,
  playSoundEffect,
} from '../../domain/sound';
import {
  LOBBY_QUICK_CHATS,
  type LobbyEmoteKind,
  type TogetherPlayer,
} from '../../transport/togetherRoom';
import {
  build3DAvatarRig,
  disposeObject3D,
  makeStandardMat,
  type Avatar3DRig,
} from '../avatar3d/avatarBuilder';
import {
  attachResponsiveResize,
  RigidBodyWorld,
  setupToyEnvironment,
  SpringScalar,
  ToyParticleSystem,
} from '../gameEngine/toyEngine3d';
import type { QueuedPartyAction } from './PartyHostStage3D';

interface TogetherPlayground3DProps {
  players: TogetherPlayer[];
  actionQueueRef?: MutableRefObject<QueuedPartyAction[]>;
  praiseStarsCount?: number;
  photoPoseActive?: boolean;
  captureTrigger?: number;
  onPhotoCaptured?: () => void;
}

interface ProjectedTag {
  id: string;
  name: string;
  isAi: boolean;
  xPct: number;
  yPct: number;
  emoteLabel?: string;
  chatText?: string;
  chatColor?: string;
}

interface PlaygroundActor {
  player: TogetherPlayer;
  rig: Avatar3DRig;
  homeX: number;
  homeZ: number;
  posX: number;
  posZ: number;
  velX: number;
  velZ: number;
  targetVelX: number;
  targetVelZ: number;
  moveHoldSec: number;
  facingY: number;
  posY: number;
  velY: number;
  landed: boolean;
  scaleSpring: SpringScalar;
  phaseOffset: number;
  activeEmote: LobbyEmoteKind | null;
  emoteTimer: number;
  chatText: string | null;
  chatColor: string | null;
  chatTimer: number;
  backflipProgress: number;
  tearParticleTimer: number;
  trampolineCooldown: number;
  bellCooldown: number;
}

const EMOTE_BUBBLE_TEXT: Record<LobbyEmoteKind, string> = {
  jump: '신나게 점프!',
  laugh: '하하하!',
  cry: '으앙!',
  backflip: '백덤블링!',
  cheer: '만세!',
};

const TRAMPOLINE_POS = { x: -3.5, z: 1.3 } as const;
const BELL_STAND_POS = { x: 3.5, z: 1.3 } as const;
const DREAM_TREE_POS = { x: 0, z: -3.3 } as const;
const BEACH_BALL_RADIUS = 0.55;

export function getDreamTreeLevel(praiseStarsCount: number): 1 | 2 | 3 | 4 {
  const safe = Number.isFinite(praiseStarsCount)
    ? Math.max(0, Math.floor(praiseStarsCount))
    : 0;
  if (safe >= 30) return 4;
  if (safe >= 15) return 3;
  if (safe >= 5) return 2;
  return 1;
}

function createBeachBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const stripes = [
    '#EF4444',
    '#FFFFFF',
    '#FACC15',
    '#FFFFFF',
    '#38BDF8',
    '#22C55E',
  ];
  if (ctx) {
    const stripeW = canvas.width / stripes.length;
    stripes.forEach((color, idx) => {
      ctx.fillStyle = color;
      ctx.fillRect(idx * stripeW, 0, stripeW + 1, canvas.height);
    });
    // 위·아래 흰색 원형 패치 영역
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, 16);
    ctx.fillRect(0, canvas.height - 16, canvas.width, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTrampolineMesh(): THREE.Group {
  const group = new THREE.Group();

  // 받침 다리 4개
  const legMat = makeStandardMat('#1e293b', { roughness: 0.4, metalness: 0.2 });
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 0.24, 10),
      legMat,
    );
    leg.position.set(Math.cos(ang) * 0.72, 0.12, Math.sin(ang) * 0.72);
    leg.castShadow = true;
    group.add(leg);
  }

  // 무지개 외곽 스프링 링 3단
  const rainbowRings: Array<{ r: number; tube: number; y: number; color: string }> = [
    { r: 0.86, tube: 0.09, y: 0.22, color: '#38BDF8' },
    { r: 0.76, tube: 0.08, y: 0.26, color: '#FACC15' },
    { r: 0.66, tube: 0.07, y: 0.29, color: '#FB7185' },
  ];
  for (const ring of rainbowRings) {
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(ring.r, ring.tube, 12, 28),
      makeStandardMat(ring.color, { roughness: 0.32 }),
    );
    torus.rotation.x = Math.PI / 2;
    torus.position.y = ring.y;
    torus.castShadow = true;
    torus.receiveShadow = true;
    group.add(torus);
  }

  // 중앙 탄성 점프 패드
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.08, 24),
    makeStandardMat('#FEF08A', { roughness: 0.45 }),
  );
  pad.position.y = 0.27;
  pad.receiveShadow = true;
  group.add(pad);

  const centerTarget = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.09, 5),
    makeStandardMat('#A78BFA', {
      roughness: 0.35,
      emissive: '#7C3AED',
      emissiveIntensity: 0.22,
    }),
  );
  centerTarget.position.y = 0.28;
  group.add(centerTarget);

  // 둘레 스프링 코일 캡 8개
  const coilColors = ['#4ADE80', '#F472B6', '#FACC15', '#38BDF8'];
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const coil = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 8),
      makeStandardMat(coilColors[i % coilColors.length], { roughness: 0.3 }),
    );
    coil.position.set(Math.cos(ang) * 0.84, 0.31, Math.sin(ang) * 0.84);
    group.add(coil);
  }

  return group;
}

function buildBeachBallMesh(): { group: THREE.Group; spinner: THREE.Group } {
  const group = new THREE.Group();
  const spinner = new THREE.Group();
  group.add(spinner);

  const ballTex = createBeachBallTexture();
  const ballMat = new THREE.MeshStandardMaterial({
    map: ballTex,
    roughness: 0.26,
    metalness: 0.06,
  });
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(BEACH_BALL_RADIUS, 24, 20),
    ballMat,
  );
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  spinner.add(sphere);

  const capMat = makeStandardMat('#FFFFFF', { roughness: 0.25 });
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), capMat);
  topCap.scale.set(1, 0.35, 1);
  topCap.position.y = BEACH_BALL_RADIUS - 0.02;
  spinner.add(topCap);

  const bottomCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), capMat);
  bottomCap.scale.set(1, 0.35, 1);
  bottomCap.position.y = -(BEACH_BALL_RADIUS - 0.02);
  spinner.add(bottomCap);

  return { group, spinner };
}

function buildBellStandMesh(): { group: THREE.Group; bellPivot: THREE.Group } {
  const group = new THREE.Group();

  // 원형 받침대
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.76, 0.16, 20),
    makeStandardMat('#FDE047', { roughness: 0.45 }),
  );
  base.position.y = 0.08;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // 귀여운 양쪽 나무 기둥 + 상단 가로보
  const woodMat = makeStandardMat('#B45309', { roughness: 0.55 });
  const leftPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 1.95, 12),
    woodMat,
  );
  leftPost.position.set(-0.44, 1.05, 0);
  leftPost.castShadow = true;
  group.add(leftPost);

  const rightPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 1.95, 12),
    woodMat,
  );
  rightPost.position.set(0.44, 1.05, 0);
  rightPost.castShadow = true;
  group.add(rightPost);

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.18, 0.22),
    makeStandardMat('#D97706', { roughness: 0.5 }),
  );
  beam.position.set(0, 2.04, 0);
  beam.castShadow = true;
  group.add(beam);

  // 기둥 꼭대기 장식 구슬
  const capMat = makeStandardMat('#FB7185', { roughness: 0.32 });
  for (const sx of [-0.44, 0.44]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), capMat);
    finial.position.set(sx, 2.22, 0);
    group.add(finial);
  }

  // 흔들리는 황금 종 피벗
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 1.96, 0);
  group.add(bellPivot);

  const goldMat = makeStandardMat('#FACC15', {
    roughness: 0.22,
    metalness: 0.38,
    emissive: '#F59E0B',
    emissiveIntensity: 0.35,
  });

  const hanger = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.028, 8, 16),
    goldMat,
  );
  hanger.position.y = -0.05;
  bellPivot.add(hanger);

  const bellCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 12),
    goldMat,
  );
  bellCrown.position.y = -0.22;
  bellCrown.castShadow = true;
  bellPivot.add(bellCrown);

  const bellBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.36, 0.42, 18),
    goldMat,
  );
  bellBody.position.y = -0.4;
  bellBody.castShadow = true;
  bellPivot.add(bellBody);

  const bellRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.045, 10, 22),
    goldMat,
  );
  bellRim.rotation.x = Math.PI / 2;
  bellRim.position.y = -0.6;
  bellPivot.add(bellRim);

  const clapper = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 12, 10),
    makeStandardMat('#FEF08A', {
      roughness: 0.2,
      emissive: '#FACC15',
      emissiveIntensity: 0.5,
    }),
  );
  clapper.position.y = -0.66;
  bellPivot.add(clapper);

  return { group, bellPivot };
}

function createFivePointStarGeometry(outerR: number, innerR: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(ang) * r;
    const y = -Math.sin(ang) * r;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildDreamTreeMesh(level: 1 | 2 | 3 | 4): {
  group: THREE.Group;
  topStar: THREE.Object3D | null;
} {
  const group = new THREE.Group();
  let topStar: THREE.Object3D | null = null;

  // 화단 받침대
  const planterRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.04, 0.24, 22),
    makeStandardMat('#D97706', { roughness: 0.55 }),
  );
  planterRim.position.y = 0.12;
  planterRim.castShadow = true;
  planterRim.receiveShadow = true;
  group.add(planterRim);

  const planterSoil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.82, 0.08, 20),
    makeStandardMat('#86EFAC', { roughness: 0.65 }),
  );
  planterSoil.position.y = 0.23;
  group.add(planterSoil);

  if (level === 1) {
    // Lv.1 새싹 나무 (0~4별): 아담한 줄기 + 연두색 새싹 수관
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.21, 0.95, 12),
      makeStandardMat('#92400E', { roughness: 0.6 }),
    );
    trunk.position.y = 0.7;
    trunk.castShadow = true;
    group.add(trunk);

    const sproutClusters: Array<{ x: number; y: number; z: number; r: number; c: string }> = [
      { x: 0, y: 1.35, z: 0, r: 0.52, c: '#A3E635' },
      { x: -0.32, y: 1.2, z: 0.14, r: 0.36, c: '#4ADE80' },
      { x: 0.32, y: 1.22, z: -0.1, r: 0.36, c: '#86EFAC' },
    ];
    for (const c of sproutClusters) {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(c.r, 16, 14),
        makeStandardMat(c.c, { roughness: 0.45 }),
      );
      crown.position.set(c.x, c.y, c.z);
      crown.castShadow = true;
      group.add(crown);
    }

    // 꼭대기 귀여운 새싹 잎 2장
    const leafMat = makeStandardMat('#BEF264', { roughness: 0.35 });
    const leftLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), leafMat);
    leftLeaf.scale.set(1.3, 0.45, 0.7);
    leftLeaf.position.set(-0.16, 1.92, 0);
    leftLeaf.rotation.z = 0.45;
    group.add(leftLeaf);

    const rightLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), leafMat);
    rightLeaf.scale.set(1.3, 0.45, 0.7);
    rightLeaf.position.set(0.16, 1.92, 0);
    rightLeaf.rotation.z = -0.45;
    group.add(rightLeaf);
  } else if (level === 2) {
    // Lv.2 분홍 꽃나무 (5~14별): 풍성한 분홍 벚꽃 구름 수관
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.3, 1.5, 14),
      makeStandardMat('#78350F', { roughness: 0.6 }),
    );
    trunk.position.y = 0.95;
    trunk.castShadow = true;
    group.add(trunk);

    const blossomClouds: Array<{ x: number; y: number; z: number; r: number; c: string }> = [
      { x: 0, y: 2.05, z: 0, r: 0.76, c: '#F472B6' },
      { x: -0.58, y: 1.78, z: 0.22, r: 0.56, c: '#F9A8D4' },
      { x: 0.58, y: 1.8, z: 0.2, r: 0.56, c: '#FBCFE8' },
      { x: -0.38, y: 1.88, z: -0.36, r: 0.52, c: '#EC4899' },
      { x: 0.42, y: 1.9, z: -0.34, r: 0.52, c: '#F9A8D4' },
      { x: 0, y: 2.52, z: 0.08, r: 0.5, c: '#FBCFE8' },
    ];
    for (const b of blossomClouds) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(b.r, 18, 14),
        makeStandardMat(b.c, { roughness: 0.42 }),
      );
      puff.position.set(b.x, b.y, b.z);
      puff.castShadow = true;
      group.add(puff);
    }

    // 꽃봉오리 포인트
    const budMat = makeStandardMat('#FEF08A', { roughness: 0.3 });
    const budOffsets = [
      [-0.45, 2.05, 0.62],
      [0.48, 1.96, 0.6],
      [0, 2.4, 0.56],
      [-0.18, 1.65, 0.62],
    ] as const;
    for (const [bx, by, bz] of budOffsets) {
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), budMat);
      bud.position.set(bx, by, bz);
      group.add(bud);
    }
  } else if (level === 3) {
    // Lv.3 황금 열매 나무 (15~29별): 초록 수관 + 반짝이는 황금 열매 구체 5개
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 1.8, 14),
      makeStandardMat('#78350F', { roughness: 0.6 }),
    );
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    group.add(trunk);

    const greenClouds: Array<{ x: number; y: number; z: number; r: number; c: string }> = [
      { x: 0, y: 2.32, z: 0, r: 0.86, c: '#22C55E' },
      { x: -0.68, y: 2.02, z: 0.24, r: 0.62, c: '#4ADE80' },
      { x: 0.68, y: 2.04, z: 0.24, r: 0.62, c: '#4ADE80' },
      { x: -0.46, y: 2.12, z: -0.44, r: 0.58, c: '#16A34A' },
      { x: 0.46, y: 2.12, z: -0.44, r: 0.58, c: '#16A34A' },
      { x: 0, y: 2.86, z: 0.06, r: 0.58, c: '#86EFAC' },
    ];
    for (const g of greenClouds) {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(g.r, 18, 14),
        makeStandardMat(g.c, { roughness: 0.45 }),
      );
      crown.position.set(g.x, g.y, g.z);
      crown.castShadow = true;
      group.add(crown);
    }

    // 반짝이는 황금 열매 구체 5개
    const fruitMat = makeStandardMat('#FACC15', {
      roughness: 0.18,
      metalness: 0.35,
      emissive: '#F59E0B',
      emissiveIntensity: 0.55,
    });
    const fruitCoords: ReadonlyArray<readonly [number, number, number]> = [
      [-0.64, 1.88, 0.68],
      [0.64, 1.9, 0.68],
      [0, 2.18, 0.84],
      [-0.38, 2.58, 0.56],
      [0.4, 2.56, 0.56],
    ];
    for (const [fx, fy, fz] of fruitCoords) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), fruitMat);
      fruit.position.set(fx, fy, fz);
      fruit.castShadow = true;
      group.add(fruit);
    }
  } else {
    // Lv.4 무지개 별빛 대왕나무 (30별+): 대형 다채색 수관 + 꼭대기에서 회전하는 황금 대형 별
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.48, 2.15, 16),
      makeStandardMat('#78350F', { roughness: 0.58 }),
    );
    trunk.position.y = 1.25;
    trunk.castShadow = true;
    group.add(trunk);

    const rainbowCrowns: Array<{ x: number; y: number; z: number; r: number; c: string }> = [
      { x: 0, y: 2.55, z: 0, r: 0.96, c: '#4ADE80' },
      { x: -0.86, y: 2.22, z: 0.28, r: 0.68, c: '#FB7185' },
      { x: 0.86, y: 2.24, z: 0.28, r: 0.68, c: '#38BDF8' },
      { x: -0.58, y: 2.75, z: 0.36, r: 0.62, c: '#FACC15' },
      { x: 0.58, y: 2.76, z: 0.36, r: 0.62, c: '#A78BFA' },
      { x: -0.56, y: 2.38, z: -0.5, r: 0.64, c: '#FB923C' },
      { x: 0.56, y: 2.38, z: -0.5, r: 0.64, c: '#F472B6' },
      { x: 0, y: 3.16, z: 0.08, r: 0.64, c: '#FEF08A' },
    ];
    for (const rc of rainbowCrowns) {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(rc.r, 18, 14),
        makeStandardMat(rc.c, { roughness: 0.36 }),
      );
      crown.position.set(rc.x, rc.y, rc.z);
      crown.castShadow = true;
      group.add(crown);
    }

    // 수관 둘레 반짝 열매 보석
    const gemMat = makeStandardMat('#FEF08A', {
      roughness: 0.16,
      metalness: 0.3,
      emissive: '#FACC15',
      emissiveIntensity: 0.6,
    });
    const gemCoords: ReadonlyArray<readonly [number, number, number]> = [
      [-0.82, 2.1, 0.82],
      [0.82, 2.1, 0.82],
      [0, 2.38, 0.96],
      [-0.46, 2.9, 0.78],
      [0.46, 2.9, 0.78],
    ];
    for (const [gx, gy, gz] of gemCoords) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), gemMat);
      gem.position.set(gx, gy, gz);
      group.add(gem);
    }

    // 꼭대기 회전 황금 대형 별
    const starHolder = new THREE.Group();
    starHolder.position.set(0, 4.02, 0.1);
    const starMesh = new THREE.Mesh(
      createFivePointStarGeometry(0.52, 0.24, 0.16),
      makeStandardMat('#FACC15', {
        roughness: 0.16,
        metalness: 0.36,
        emissive: '#FDE047',
        emissiveIntensity: 0.72,
      }),
    );
    starMesh.castShadow = true;
    starHolder.add(starMesh);
    group.add(starHolder);
    topStar = starHolder;
  }

  return { group, topStar };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawVectorStar2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fillColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();
  ctx.restore();
}

function formatPhotoDates(now = new Date()): {
  displayDate: string;
  fileStamp: string;
} {
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return {
    displayDate: `${yyyy}.${mm}.${dd}`,
    fileStamp: `${yyyy}${mm}${dd}`,
  };
}

function captureAndDownloadPolaroid(
  sourceCanvas: HTMLCanvasElement,
  players: TogetherPlayer[],
  treeLevel: 1 | 2 | 3 | 4,
  praiseStars: number,
): void {
  if (typeof document === 'undefined') return;
  try {
    const outW = 1240;
    const outH = 940;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    const { displayDate, fileStamp } = formatPhotoDates(new Date());

    // 1) 바깥 노란색 장난감 블록 폴라로이드 보드
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(0, 0, outW, outH);

    // 은은한 도트 장식
    ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
    for (let gx = 28; gx < outW; gx += 44) {
      for (let gy = 28; gy < outH; gy += 44) {
        ctx.beginPath();
        ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 안쪽 흰색 폴라로이드 프레임 입체 그림자
    drawRoundedRectPath(ctx, 34, 34, outW - 68, outH - 60, 32);
    ctx.fillStyle = '#1e293b';
    ctx.fill();

    // 안쪽 순백색 폴라로이드 매트
    drawRoundedRectPath(ctx, 34, 24, outW - 68, outH - 64, 32);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // 2) 상단 헤더: 노란 장난감 타이틀 바 + 날짜 뱃지 (이모지 0개 · 벡터 도형만 사용)
    drawRoundedRectPath(ctx, 68, 52, outW - 136, 78, 22);
    ctx.fillStyle = '#FACC15';
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    drawVectorStar2D(ctx, 108, 91, 18, 8.5, '#FFFFFF');
    drawVectorStar2D(ctx, 646, 91, 15, 7, '#FEF9C3');

    ctx.font = '900 36px "Jua", "Pretendard", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#1e293b';
    ctx.strokeText('원촌게임방 우리반 기념사진', 142, 93);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('원촌게임방 우리반 기념사진', 142, 93);

    // 꿈나무 레벨 미니 칩
    const treeChipText = `꿈나무 Lv.${treeLevel} · 별 ${praiseStars}개`;
    ctx.font = '800 20px "Jua", "Pretendard", sans-serif';
    const treeChipW = Math.max(196, ctx.measureText(treeChipText).width + 38);
    const dateBadgeW = 166;
    const dateBadgeX = outW - 92 - dateBadgeW;
    const treeChipX = dateBadgeX - 14 - treeChipW;

    drawRoundedRectPath(ctx, treeChipX, 68, treeChipW, 46, 23);
    ctx.fillStyle = '#DCFCE7';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1e293b';
    ctx.fillText(treeChipText, treeChipX + treeChipW / 2, 92);

    // 오늘 날짜 YYYY.MM.DD 뱃지
    drawRoundedRectPath(ctx, dateBadgeX, 68, dateBadgeW, 46, 23);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();
    ctx.font = '900 22px "Jua", "Pretendard", monospace';
    ctx.fillStyle = '#1e293b';
    ctx.fillText(displayDate, dateBadgeX + dateBadgeW / 2, 92);

    // 3) 중앙 3D 스냅샷 액자 영역
    const photoX = 68;
    const photoY = 148;
    const photoW = outW - 136;
    const photoH = 590;

    ctx.save();
    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 24);
    ctx.clip();

    // 투명 알파 캔버스 뒤쪽 하늘~잔디 배경 그라데이션 합성
    const bgGrad = ctx.createLinearGradient(0, photoY, 0, photoY + photoH);
    bgGrad.addColorStop(0, '#7DD3FC');
    bgGrad.addColorStop(0.58, '#E0F2FE');
    bgGrad.addColorStop(1, '#DCFCE7');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(photoX, photoY, photoW, photoH);

    const srcW = Math.max(1, sourceCanvas.width);
    const srcH = Math.max(1, sourceCanvas.height);
    const scale = Math.max(photoW / srcW, photoH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx = photoX + (photoW - drawW) / 2;
    const dy = photoY + (photoH - drawH) / 2;
    ctx.drawImage(sourceCanvas, dx, dy, drawW, drawH);
    ctx.restore();

    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 24);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // 4) 하단 참여 학생 이름표 영역
    const names =
      players.length > 0
        ? players.map((p) => p.name)
        : ['우리반 친구들과 함께!'];

    ctx.font = '800 22px "Jua", "Pretendard", sans-serif';
    const chipGap = 12;
    const chipH = 44;
    const chipPadX = 22;
    const chipWidths = names.map(
      (n) => Math.min(240, Math.max(84, ctx.measureText(n).width + chipPadX * 2)),
    );

    // 최대 2줄 자동 줄바꿈 배치 (20~40명 다인원 학급일 때 초과 인원은 '외 N명'으로 깔끔하게 축약)
    const maxRowW = outW - 150;
    const rows: Array<Array<{ label: string; width: number; isHighlight: boolean }>> = [[]];
    let currentRowW = 0;
    let omittedCount = 0;
    names.forEach((label, idx) => {
      if (omittedCount > 0) {
        omittedCount += 1;
        return;
      }
      const w = chipWidths[idx];
      const isAi = players[idx]?.isAi ?? false;
      if (currentRowW > 0 && currentRowW + chipGap + w > maxRowW && rows.length < 2) {
        rows.push([]);
        currentRowW = 0;
      }
      const targetRow = rows[rows.length - 1];
      if (currentRowW + (targetRow.length > 0 ? chipGap : 0) + w <= maxRowW || targetRow.length === 0) {
        targetRow.push({ label, width: w, isHighlight: !isAi });
        currentRowW += (targetRow.length > 1 ? chipGap : 0) + w;
      } else {
        omittedCount += 1;
      }
    });
    if (omittedCount > 0) {
      const lastRow = rows[rows.length - 1];
      let extraCount = omittedCount;
      let summaryLabel = `외 ${extraCount}명`;
      let summaryW = Math.min(200, Math.max(92, ctx.measureText(summaryLabel).width + chipPadX * 2));
      while (
        lastRow.length > 1 &&
        lastRow.reduce((acc, item) => acc + item.width, 0) + lastRow.length * chipGap + summaryW >
          maxRowW
      ) {
        lastRow.pop();
        extraCount += 1;
        summaryLabel = `외 ${extraCount}명`;
        summaryW = Math.min(200, Math.max(92, ctx.measureText(summaryLabel).width + chipPadX * 2));
      }
      lastRow.push({ label: summaryLabel, width: summaryW, isHighlight: false });
    }

    const footerTop = 758;
    const totalRowsH = rows.length * chipH + (rows.length - 1) * 10;
    let curY = footerTop + Math.max(0, (112 - totalRowsH) / 2);

    for (const row of rows) {
      const rowW =
        row.reduce((acc, item) => acc + item.width, 0) +
        Math.max(0, row.length - 1) * chipGap;
      let curX = (outW - rowW) / 2;

      for (const chip of row) {
        // 이름표 하단 그림자
        drawRoundedRectPath(ctx, curX, curY + 4, chip.width, chipH, 22);
        ctx.fillStyle = '#1e293b';
        ctx.fill();

        // 이름표 본체
        drawRoundedRectPath(ctx, curX, curY, chip.width, chipH, 22);
        ctx.fillStyle = chip.isHighlight ? '#FEF08A' : '#F1F5F9';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#1e293b';
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(chip.label, curX + chip.width / 2, curY + chipH / 2 + 1);

        curX += chip.width + chipGap;
      }
      curY += chipH + 10;
    }

    const dataUrl = outCanvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `wonchon-class-photo-${fileStamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // 캔버스 추출 미지원 환경(테스트 등)에서는 조용히 무시
  }
}

/**
 * 전자칠판(선생님) 3D 운동장 대기실 무대
 * - 입장한 학생·AI 친구의 3D 아바타가 하늘에서 퐁퐁 떨어져 착지!
 * - 실시간 이동(앞뒤좌우 보간)·감정표현 5종·빠른 말풍선 4종(LOBBY_CHAT) 재생!
 * - 미니 상호작용 오브젝트 3종(무지개 점프 트램펄린 · 거대 비치볼 물리 · 반짝 칭찬 종 스탠드)
 * - 학급 협동 누적 성장 '우리반 꿈나무' (Lv.1 ~ Lv.4) & 단체 포토부스 폴라로이드 촬영!
 */
export function TogetherPlayground3D({
  players,
  actionQueueRef,
  praiseStarsCount = 0,
  photoPoseActive = false,
  captureTrigger = 0,
  onPhotoCaptured,
}: TogetherPlayground3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playersRef = useRef<TogetherPlayer[]>(players);
  playersRef.current = players;

  const safePraiseStars = Number.isFinite(praiseStarsCount)
    ? Math.max(0, Math.floor(praiseStarsCount))
    : 0;
  const praiseStarsRef = useRef<number>(safePraiseStars);
  praiseStarsRef.current = safePraiseStars;

  const photoPoseRef = useRef<boolean>(photoPoseActive);
  photoPoseRef.current = photoPoseActive;

  const captureTriggerRef = useRef<number>(captureTrigger);
  captureTriggerRef.current = captureTrigger;

  const onPhotoCapturedRef = useRef(onPhotoCaptured);
  onPhotoCapturedRef.current = onPhotoCaptured;

  const [nameTags, setNameTags] = useState<ProjectedTag[]>([]);
  const currentTreeLevel = getDreamTreeLevel(safePraiseStars);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const width = Math.max(320, container.clientWidth || 720);
    const height = Math.max(240, container.clientHeight || 360);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    setupToyEnvironment(scene, {
      topColor: '#38BDF8',
      midColor: '#BAE6FD',
      horizonColor: '#FEF9C3',
      fogColor: '#E0F2FE',
      fogDensity: 0.014,
    });

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(0, 6.2, 12.6);
    camera.lookAt(0, 0.85, 0);

    // 3D 원형 초록 운동장 바닥 + 무지개 울타리
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.0, 0.7, 40),
      makeStandardMat('#4ADE80', { roughness: 0.6 }),
    );
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    scene.add(ground);

    const innerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 0.04, 36),
      makeStandardMat('#86EFAC', { roughness: 0.7 }),
    );
    innerRing.position.y = 0.02;
    innerRing.receiveShadow = true;
    scene.add(innerRing);

    const centerStar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.05, 5),
      makeStandardMat('#FEF08A', { roughness: 0.5 }),
    );
    centerStar.position.y = 0.04;
    scene.add(centerStar);

    // 운동장 둘레 알록달록 장난감 기둥
    const postColors = ['#FB7185', '#FACC15', '#38BDF8', '#A78BFA', '#FB923C', '#34D399'];
    for (let i = 0; i < 12; i += 1) {
      const ang = (i / 12) * Math.PI * 2;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.9, 10),
        makeStandardMat(postColors[i % postColors.length], { roughness: 0.4 }),
      );
      post.position.set(Math.cos(ang) * 5.2, 0.45, Math.sin(ang) * 5.2);
      post.castShadow = true;
      scene.add(post);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        makeStandardMat('#FFFFFF', { roughness: 0.3 }),
      );
      cap.position.set(Math.cos(ang) * 5.2, 0.96, Math.sin(ang) * 5.2);
      scene.add(cap);
    }

    // --- 1) 무지개 점프 트램펄린 패드 (x: -3.5, z: 1.3) ---
    const trampolineGroup = buildTrampolineMesh();
    trampolineGroup.position.set(TRAMPOLINE_POS.x, 0, TRAMPOLINE_POS.z);
    scene.add(trampolineGroup);
    const trampolineSpring = new SpringScalar(1, 340, 14);

    // --- 2) 거대 장난감 비치볼 (초기 x: 0, z: 1.6, 반지름 0.55) ---
    const { group: beachBallGroup, spinner: beachBallSpinner } = buildBeachBallMesh();
    let ballX = 0;
    let ballZ = 1.6;
    let ballY = BEACH_BALL_RADIUS;
    let ballVx = 0;
    let ballVz = 0;
    let ballVy = 0;
    let ballDustTimer = 0;
    let lastBallSfxAt = 0;
    beachBallGroup.position.set(ballX, ballY, ballZ);
    scene.add(beachBallGroup);

    // --- 3) 반짝 칭찬 종 스탠드 (x: 3.5, z: 1.3) ---
    const { group: bellStandGroup, bellPivot } = buildBellStandMesh();
    bellStandGroup.position.set(BELL_STAND_POS.x, 0, BELL_STAND_POS.z);
    scene.add(bellStandGroup);
    let bellSwingAmp = 0;
    let bellSwingPhase = 0;

    // --- 4) 학급 협동 누적 성장 '우리반 꿈나무' (x: 0, z: -3.3) ---
    const dreamTreeHolder = new THREE.Group();
    dreamTreeHolder.position.set(DREAM_TREE_POS.x, 0, DREAM_TREE_POS.z);
    scene.add(dreamTreeHolder);
    let builtTreeLevel: 1 | 2 | 3 | 4 | null = null;
    let dreamTreeTopStar: THREE.Object3D | null = null;

    const rebuildDreamTreeIfNeeded = (particlesSys?: ToyParticleSystem) => {
      const nextLevel = getDreamTreeLevel(praiseStarsRef.current);
      if (builtTreeLevel === nextLevel) return;
      const wasUpgrade = builtTreeLevel !== null && nextLevel > builtTreeLevel;
      builtTreeLevel = nextLevel;

      while (dreamTreeHolder.children.length > 0) {
        const child = dreamTreeHolder.children[0];
        dreamTreeHolder.remove(child);
        disposeObject3D(child);
      }

      const built = buildDreamTreeMesh(nextLevel);
      dreamTreeHolder.add(built.group);
      dreamTreeTopStar = built.topStar;

      if (wasUpgrade && particlesSys) {
        particlesSys.spawnBurst(
          new THREE.Vector3(DREAM_TREE_POS.x, 2.2, DREAM_TREE_POS.z + 0.4),
          ['#FACC15', '#4ADE80', '#F472B6', '#38BDF8'],
          24,
        );
      }
    };
    rebuildDreamTreeIfNeeded();

    const physicsWorld = new RigidBodyWorld(scene);
    const particles = new ToyParticleSystem(scene, physicsWorld);
    const actors = new Map<string, PlaygroundActor>();

    let wasPhotoPoseActive = false;
    let photoSparkleTimer = 0;
    let lastCapturedTrigger = captureTriggerRef.current;

    const computeHomePosition = (index: number, total: number) => {
      if (total <= 1) return { x: 0, z: 0.4 };
      const ringRadius = total <= 4 ? 2.1 : 3.0;
      const ang = (index / total) * Math.PI * 2 - Math.PI / 2;
      return {
        x: Math.cos(ang) * ringRadius,
        z: Math.sin(ang) * ringRadius * 0.68 - 0.15,
      };
    };

    const computePhotoLineupPosition = (index: number, total: number) => {
      if (total <= 1) return { x: 0, z: 1.1 };
      if (total <= 5) {
        const spacing = Math.min(1.18, 4.4 / Math.max(1, total - 1));
        const x = (index - (total - 1) / 2) * spacing;
        const archZ = 1.15 - Math.abs(index - (total - 1) / 2) * 0.1;
        return { x, z: archZ };
      }
      const frontCount = Math.ceil(total / 2);
      const backCount = total - frontCount;
      if (index < frontCount) {
        const spacing = Math.min(1.15, 4.6 / Math.max(1, frontCount - 1));
        return {
          x: (index - (frontCount - 1) / 2) * spacing,
          z: 1.5,
        };
      }
      const backIdx = index - frontCount;
      const spacing = Math.min(1.2, 4.8 / Math.max(1, backCount - 1));
      return {
        x: backCount <= 1 ? 0 : (backIdx - (backCount - 1) / 2) * spacing,
        z: 0.35,
      };
    };

    const syncActors = () => {
      const list = playersRef.current;
      const activeIds = new Set(list.map((p) => p.id));

      for (const [id, actor] of actors.entries()) {
        if (!activeIds.has(id)) {
          actor.rig.cancelFaceLoad();
          scene.remove(actor.rig.root);
          disposeObject3D(actor.rig.root);
          actors.delete(id);
        }
      }

      list.forEach((player, idx) => {
        const home = computeHomePosition(idx, list.length);
        const existing = actors.get(player.id);
        if (existing) {
          existing.homeX = home.x;
          existing.homeZ = home.z;
          existing.player = player;
          return;
        }

        const rig = build3DAvatarRig({
          student: {
            id:
              player.id === 's1' || player.id === 's2' || player.id === 's3'
                ? player.id
                : 's1',
            name: player.name,
            photoDataUrl: player.photoDataUrl,
            shirtColor: player.shirtColor,
            avatarTraits: player.avatarTraits,
            avatarMode: player.avatarMode,
            glbUrl: player.glbUrl,
          },
          equipment: player.equipment,
        });
        rig.root.scale.setScalar(0.76);
        rig.root.position.set(home.x, 6.2 + (idx % 3) * 0.8, home.z);
        scene.add(rig.root);

        actors.set(player.id, {
          player,
          rig,
          homeX: home.x,
          homeZ: home.z,
          posX: home.x,
          posZ: home.z,
          velX: 0,
          velZ: 0,
          targetVelX: 0,
          targetVelZ: 0,
          moveHoldSec: 0,
          facingY: 0,
          posY: 6.2 + (idx % 3) * 0.8,
          velY: 0,
          landed: false,
          scaleSpring: new SpringScalar(0.76, 300, 14),
          phaseOffset: idx * 0.85,
          activeEmote: null,
          emoteTimer: 0,
          chatText: null,
          chatColor: null,
          chatTimer: 0,
          backflipProgress: 0,
          tearParticleTimer: 0,
          trampolineCooldown: 0,
          bellCooldown: 0,
        });
      });
    };

    const drainLobbyActions = () => {
      if (!actionQueueRef || actionQueueRef.current.length === 0) return;
      const batch = actionQueueRef.current.splice(0, actionQueueRef.current.length);
      for (const item of batch) {
        const actor = actors.get(item.playerId);
        if (!actor || !actor.landed) continue;

        if (item.action.kind === 'LOBBY_MOVE') {
          const { dx, dz, x, z } = item.action;
          const mag = Math.hypot(dx, dz);
          if (mag > 0.08) {
            actor.targetVelX = Math.max(-1, Math.min(1, dx)) * 4.2;
            actor.targetVelZ = Math.max(-1, Math.min(1, dz)) * 4.2;
            actor.moveHoldSec = 0.65;
            actor.facingY = Math.atan2(actor.targetVelX, actor.targetVelZ);
          } else {
            actor.targetVelX = 0;
            actor.targetVelZ = 0;
            actor.moveHoldSec = 0;
          }
          if (typeof x === 'number' && Number.isFinite(x)) {
            actor.posX += (x - actor.posX) * 0.25;
          }
          if (typeof z === 'number' && Number.isFinite(z)) {
            actor.posZ += (z - actor.posZ) * 0.25;
          }
        } else if (item.action.kind === 'LOBBY_CHAT') {
          const chatId = item.action.chat;
          const quickChat = LOBBY_QUICK_CHATS.find((c) => c.id === chatId);
          if (quickChat) {
            actor.chatText = quickChat.text;
            actor.chatColor = quickChat.color;
            actor.chatTimer = 2.8;
            actor.velY = Math.max(actor.velY, 6.2);
            actor.scaleSpring.impulse(1.85);
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.35, actor.posZ),
              [quickChat.color, '#FFFFFF', '#FACC15'],
              12,
            );
            playSoundEffect('pop', false);
          }
        } else if (item.action.kind === 'LOBBY_EMOTE') {
          const emote = item.action.emote;
          actor.activeEmote = emote;
          actor.emoteTimer = emote === 'backflip' ? 0.95 : 1.75;
          actor.scaleSpring.impulse(2.2);

          if (emote === 'jump') {
            actor.velY = 9.2;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 0.2, actor.posZ),
              ['#FFFFFF', '#BAE6FD', '#FEF08A'],
              10,
            );
          } else if (emote === 'backflip') {
            actor.velY = 11.4;
            actor.backflipProgress = 0.001;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 0.8, actor.posZ),
              ['#FACC15', '#F472B6', '#38BDF8', '#4ADE80'],
              20,
            );
          } else if (emote === 'laugh') {
            actor.velY = 5.4;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.5, actor.posZ),
              ['#FACC15', '#FEF08A', '#FB7185'],
              14,
            );
          } else if (emote === 'cry') {
            actor.tearParticleTimer = 0;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.45, actor.posZ),
              ['#38BDF8', '#7DD3FC', '#E0F2FE'],
              14,
            );
          } else if (emote === 'cheer') {
            actor.velY = 6.8;
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 1.5, actor.posZ),
              ['#4ADE80', '#FACC15', '#A78BFA', '#FB7185'],
              16,
            );
          }
        }
      }
    };

    const detachResize = attachResponsiveResize(container, camera, renderer);
    const projVec = new THREE.Vector3();
    let rafId = 0;
    let prevNow = performance.now();
    let lastTagSync = 0;

    const clampInsideView = (actor: PlaygroundActor) => {
      // 1) NaN / Infinity 원천 방어
      if (!Number.isFinite(actor.posX)) actor.posX = actor.homeX;
      if (!Number.isFinite(actor.posZ)) actor.posZ = actor.homeZ;
      if (!Number.isFinite(actor.posY)) actor.posY = 0;

      // 2) 원형 운동장 물리 안전 경계
      actor.posZ = Math.max(-3.5, Math.min(2.8, actor.posZ));
      const maxXByAspect = Math.max(2.5, Math.min(4.0, camera.aspect * 2.65));
      actor.posX = Math.max(-maxXByAspect, Math.min(maxXByAspect, actor.posX));

      const distFromCenter = Math.hypot(actor.posX, actor.posZ);
      if (distFromCenter > 4.05) {
        actor.posX = (actor.posX / distFromCenter) * 4.05;
        actor.posZ = (actor.posZ / distFromCenter) * 4.05;
      }

      // 꿈나무 화단과 겹치지 않도록 부드러운 원형 경계
      const treeDx = actor.posX - DREAM_TREE_POS.x;
      const treeDz = actor.posZ - DREAM_TREE_POS.z;
      const treeDist = Math.hypot(treeDx, treeDz);
      if (treeDist < 0.95) {
        const safeDist = treeDist > 0.001 ? treeDist : 0.001;
        actor.posX = DREAM_TREE_POS.x + (treeDx / safeDist) * 0.95;
        actor.posZ = DREAM_TREE_POS.z + (treeDz / safeDist) * 0.95;
      }

      // 3) 실시간 카메라 Frustum NDC 투영 안전 경계 검증
      projVec.set(actor.posX, 1.0, actor.posZ).project(camera);
      if (Math.abs(projVec.x) > 0.86) {
        actor.posX *= 0.86 / Math.abs(projVec.x);
      }
      if (projVec.y < -0.78) {
        actor.posZ -= 0.18;
      } else if (projVec.y > 0.78) {
        actor.posZ += 0.18;
      }
    };

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      const t = now / 1000;

      rebuildDreamTreeIfNeeded(particles);
      syncActors();
      drainLobbyActions();

      const isPhotoPose = photoPoseRef.current;
      if (isPhotoPose && !wasPhotoPoseActive) {
        photoSparkleTimer = 0.05;
      }
      wasPhotoPoseActive = isPhotoPose;

      if (isPhotoPose) {
        photoSparkleTimer -= dt;
        if (photoSparkleTimer <= 0) {
          photoSparkleTimer = 0.75;
          particles.spawnBurst(
            new THREE.Vector3((Math.random() - 0.5) * 2.8, 2.1, 0.9),
            ['#FACC15', '#F472B6', '#38BDF8', '#4ADE80', '#FFFFFF'],
            18,
          );
        }
      }

      // 꿈나무 및 꼭대기 황금 별 애니메이션
      dreamTreeHolder.rotation.z = Math.sin(t * 1.4) * 0.018;
      if (dreamTreeTopStar) {
        dreamTreeTopStar.rotation.y = t * 2.1;
        dreamTreeTopStar.position.y = 4.02 + Math.sin(t * 3.0) * 0.08;
      }

      // 트램펄린 스프링 바운스 애니메이션
      const trampScale = Math.max(0.72, trampolineSpring.step(dt));
      trampolineGroup.scale.set(
        1 + (1 - trampScale) * 0.25,
        trampScale,
        1 + (1 - trampScale) * 0.25,
      );

      // 칭찬 종 흔들림 애니메이션
      if (bellSwingAmp > 0.005) {
        bellSwingPhase += dt * 16;
        bellPivot.rotation.z = Math.sin(bellSwingPhase) * bellSwingAmp;
        bellSwingAmp *= Math.exp(-2.5 * dt);
      } else {
        bellSwingAmp = 0;
        bellPivot.rotation.z = Math.sin(t * 1.6) * 0.035;
      }

      const nextTags: ProjectedTag[] = [];
      const actorEntries = Array.from(actors.values());
      const totalActors = actorEntries.length;

      actorEntries.forEach((actor, idx) => {
        actor.trampolineCooldown = Math.max(0, actor.trampolineCooldown - dt);
        actor.bellCooldown = Math.max(0, actor.bellCooldown - dt);

        if (actor.chatTimer > 0) {
          actor.chatTimer = Math.max(0, actor.chatTimer - dt);
          if (actor.chatTimer === 0) {
            actor.chatText = null;
            actor.chatColor = null;
          }
        }

        // 포토부스 카운트다운 중이면 낙하 중이던 아바타도 즉시 착지 후 카메라 정면 대열 정렬
        if (isPhotoPose && !actor.landed) {
          actor.posY = 0;
          actor.velY = 0;
          actor.landed = true;
        }

        if (!actor.landed) {
          actor.velY -= 26 * dt;
          actor.posY += actor.velY * dt;
          if (actor.posY <= 0) {
            actor.posY = 0;
            actor.velY = 0;
            actor.landed = true;
            actor.scaleSpring.impulse(-2.8);
            particles.spawnBurst(
              new THREE.Vector3(actor.posX, 0.3, actor.posZ),
              ['#FACC15', '#38BDF8', '#F472B6', '#FFFFFF'],
              14,
            );
          }
          clampInsideView(actor);
          actor.rig.root.position.set(actor.posX, actor.posY, actor.posZ);
        } else if (isPhotoPose) {
          // 단체 포토부스: 정면 중앙 대열 정렬 + 만세/점프 포즈
          const targetSlot = computePhotoLineupPosition(idx, totalActors);
          const lerpRate = Math.min(1, dt * 8.5);
          actor.posX += (targetSlot.x - actor.posX) * lerpRate;
          actor.posZ += (targetSlot.z - actor.posZ) * lerpRate;
          actor.velX = 0;
          actor.velZ = 0;
          actor.targetVelX = 0;
          actor.targetVelZ = 0;
          actor.moveHoldSec = 0;
          actor.backflipProgress = 0;
          actor.rig.root.rotation.x = 0;

          actor.facingY = 0;
          const rotDiff = Math.atan2(
            Math.sin(0 - actor.rig.root.rotation.y),
            Math.cos(0 - actor.rig.root.rotation.y),
          );
          actor.rig.root.rotation.y += rotDiff * Math.min(1, dt * 12);

          const poseHop = Math.abs(Math.sin(t * 7.2 + idx * 0.55)) * 0.34;
          actor.posY = 0;
          actor.rig.root.position.set(actor.posX, poseHop, actor.posZ);

          actor.rig.leftLegGroup.rotation.x = 0;
          actor.rig.rightLegGroup.rotation.x = 0;
          actor.rig.rightArmPivot.rotation.set(0, 0, 2.55 + Math.sin(t * 11 + idx) * 0.22);
          actor.rig.leftArmPivot.rotation.set(0, 0, -2.55 - Math.sin(t * 11 + idx) * 0.22);

          if (actor.rig.isGlb) {
            actor.rig.updateGlbMotion(dt, 'happy');
          }
        } else {
          // 1) 태블릿 조이스틱 이동 처리 (기존 dx, dz 100% 호환 + 부드러운 속도 보간)
          if (actor.moveHoldSec > 0) {
            actor.moveHoldSec = Math.max(0, actor.moveHoldSec - dt);
            const accel = Math.min(1, dt * 16);
            actor.velX += (actor.targetVelX - actor.velX) * accel;
            actor.velZ += (actor.targetVelZ - actor.velZ) * accel;
          } else {
            const decel = Math.exp(-14 * dt);
            actor.velX *= decel;
            actor.velZ *= decel;
            if (Math.hypot(actor.velX, actor.velZ) < 0.04) {
              actor.velX = 0;
              actor.velZ = 0;
            }
          }

          const speed = Math.hypot(actor.velX, actor.velZ);
          const isMoving = speed > 0.14;
          if (speed > 0.01) {
            actor.posX += actor.velX * dt;
            actor.posZ += actor.velZ * dt;
          }
          clampInsideView(actor);

          // 1-B) 미니 상호작용 1: 무지개 점프 트램펄린 패드 (반경 1.0 이내, 1.3초 쿨다운)
          const trampDist = Math.hypot(
            actor.posX - TRAMPOLINE_POS.x,
            actor.posZ - TRAMPOLINE_POS.z,
          );
          if (
            trampDist <= 1.0 &&
            actor.posY < 0.65 &&
            actor.trampolineCooldown <= 0
          ) {
            actor.trampolineCooldown = 1.3;
            actor.velY = 12.2;
            actor.backflipProgress = 0.001;
            actor.scaleSpring.impulse(2.6);
            trampolineSpring.impulse(-3.2);
            particles.spawnJumpTrail(
              new THREE.Vector3(TRAMPOLINE_POS.x, 0.28, TRAMPOLINE_POS.z),
              '#F472B6',
            );
            particles.spawnBurst(
              new THREE.Vector3(TRAMPOLINE_POS.x, 0.42, TRAMPOLINE_POS.z),
              ['#FB7185', '#FACC15', '#38BDF8', '#4ADE80'],
              16,
            );
            playJumpSfx(false);
          }

          // 1-C) 미니 상호작용 2: 거대 비치볼 충돌/밀침 (수평 거리 < 1.05)
          const ballDx = ballX - actor.posX;
          const ballDz = ballZ - actor.posZ;
          const ballDist = Math.hypot(ballDx, ballDz);
          if (ballDist < 1.05 && actor.posY < 1.25) {
            let nx = 0;
            let nz = 1;
            if (ballDist > 0.001) {
              nx = ballDx / ballDist;
              nz = ballDz / ballDist;
            } else if (speed > 0.05) {
              nx = actor.velX / speed;
              nz = actor.velZ / speed;
            }
            const kickSpeed = Math.max(4.6, speed * 1.45);
            ballVx = nx * kickSpeed + actor.velX * 0.45;
            ballVz = nz * kickSpeed + actor.velZ * 0.45;
            if (ballY <= BEACH_BALL_RADIUS + 0.04) {
              ballVy = 3.5;
            }
            const overlap = 1.05 - ballDist;
            ballX += nx * overlap;
            ballZ += nz * overlap;
            particles.spawnDustPuff(new THREE.Vector3(ballX, 0.08, ballZ), true);
            if (now - lastBallSfxAt > 180) {
              lastBallSfxAt = now;
              playSoundEffect('pop', false);
            }
          }

          // 1-D) 미니 상호작용 3: 반짝 칭찬 종 스탠드 (반경 1.05 이내, 1.6초 쿨다운)
          const bellDist = Math.hypot(
            actor.posX - BELL_STAND_POS.x,
            actor.posZ - BELL_STAND_POS.z,
          );
          if (bellDist <= 1.05 && actor.bellCooldown <= 0) {
            actor.bellCooldown = 1.6;
            bellSwingAmp = 0.85;
            bellSwingPhase = 0;
            playCollectSfx(6, false);
            particles.spawnBurst(
              new THREE.Vector3(BELL_STAND_POS.x, 1.85, BELL_STAND_POS.z),
              ['#FACC15', '#FEF08A', '#F59E0B', '#FFFFFF'],
              22,
            );
          }

          // 2) 수직 점프/백덤블링 물리
          if (actor.posY > 0 || actor.velY > 0) {
            actor.velY -= 28 * dt;
            actor.posY = Math.max(0, actor.posY + actor.velY * dt);
            if (actor.posY === 0) actor.velY = 0;
          }

          // 3) 백덤블링 360도 공중제비 회전
          if (actor.backflipProgress > 0) {
            actor.backflipProgress = Math.min(1, actor.backflipProgress + dt * 1.65);
            actor.rig.root.rotation.x = -actor.backflipProgress * Math.PI * 2;
            if (actor.backflipProgress >= 1) {
              actor.backflipProgress = 0;
              actor.rig.root.rotation.x = 0;
              actor.scaleSpring.impulse(-2.0);
            }
          } else {
            actor.rig.root.rotation.x = 0;
          }

          // 4) 감정표현 타이머 및 파티클
          if (actor.emoteTimer > 0) {
            actor.emoteTimer = Math.max(0, actor.emoteTimer - dt);
            if (actor.activeEmote === 'cry') {
              actor.tearParticleTimer -= dt;
              if (actor.tearParticleTimer <= 0) {
                actor.tearParticleTimer = 0.24;
                particles.spawnBurst(
                  new THREE.Vector3(actor.posX, 1.35, actor.posZ + 0.25),
                  ['#38BDF8', '#BAE6FD'],
                  4,
                );
              }
            }
            if (actor.emoteTimer === 0) {
              actor.activeEmote = null;
            }
          }

          // 5) 포즈 & 팔다리 애니메이션
          const idleHop = isMoving
            ? Math.abs(Math.sin(t * 11)) * 0.16
            : actor.activeEmote === 'laugh'
              ? Math.abs(Math.sin(t * 10)) * 0.22
              : Math.abs(Math.sin(t * 4.0 + actor.phaseOffset)) * 0.14;

          actor.rig.root.position.set(actor.posX, actor.posY + idleHop, actor.posZ);

          if (isMoving) {
            const angleDiff = Math.atan2(
              Math.sin(actor.facingY - actor.rig.root.rotation.y),
              Math.cos(actor.facingY - actor.rig.root.rotation.y),
            );
            actor.rig.root.rotation.y += angleDiff * Math.min(1, dt * 12);
            const swing = Math.sin(t * 12);
            actor.rig.leftLegGroup.rotation.x = swing * 0.7;
            actor.rig.rightLegGroup.rotation.x = -swing * 0.7;
            actor.rig.leftArmPivot.rotation.set(-swing * 0.6, 0, -0.15);
            actor.rig.rightArmPivot.rotation.set(swing * 0.6, 0, 0.15);
          } else {
            actor.rig.leftLegGroup.rotation.x = 0;
            actor.rig.rightLegGroup.rotation.x = 0;
            actor.rig.root.rotation.y =
              actor.facingY + Math.sin(t * 1.5 + actor.phaseOffset) * 0.22;

            if (
              actor.activeEmote === 'cheer' ||
              actor.activeEmote === 'laugh' ||
              actor.chatTimer > 0
            ) {
              actor.rig.rightArmPivot.rotation.set(0, 0, 2.45 + Math.sin(t * 12) * 0.35);
              actor.rig.leftArmPivot.rotation.set(0, 0, -2.45 - Math.sin(t * 12) * 0.35);
            } else if (actor.activeEmote === 'cry') {
              actor.rig.rightArmPivot.rotation.set(-0.9, 0, 0.35);
              actor.rig.leftArmPivot.rotation.set(-0.9, 0, -0.35);
            } else {
              actor.rig.rightArmPivot.rotation.set(
                0,
                0,
                -2.2 + Math.sin(t * 9 + actor.phaseOffset) * 0.4,
              );
              actor.rig.leftArmPivot.rotation.set(
                0,
                0,
                0.45 + Math.cos(t * 5 + actor.phaseOffset) * 0.2,
              );
            }
          }

          if (actor.rig.isGlb) {
            actor.rig.updateGlbMotion(
              dt,
              actor.backflipProgress > 0 || actor.posY > 0.2
                ? 'jump'
                : isMoving
                  ? 'walk'
                  : actor.activeEmote === 'cheer' ||
                      actor.activeEmote === 'laugh' ||
                      actor.chatTimer > 0
                    ? 'happy'
                    : 'idle',
            );
          }
        }

        const sc = Math.max(0.45, actor.scaleSpring.step(dt));
        actor.rig.root.scale.setScalar(sc);
        actor.rig.setExpression(
          isPhotoPose
            ? 'happy'
            : actor.activeEmote === 'cry'
              ? 'hit'
              : actor.posY > 0.25 || actor.activeEmote === 'backflip'
                ? 'jump'
                : t % 3.4 < 0.14
                  ? 'blink'
                  : 'happy',
        );

        projVec.set(
          actor.rig.root.position.x,
          actor.rig.root.position.y + 2.38,
          actor.rig.root.position.z,
        );
        projVec.project(camera);
        nextTags.push({
          id: actor.player.id,
          name: actor.player.name,
          isAi: actor.player.isAi,
          xPct: Math.max(8, Math.min(92, (projVec.x * 0.5 + 0.5) * 100)),
          yPct: Math.max(10, Math.min(86, (-projVec.y * 0.5 + 0.5) * 100)),
          emoteLabel:
            actor.activeEmote && actor.emoteTimer > 0
              ? EMOTE_BUBBLE_TEXT[actor.activeEmote]
              : undefined,
          chatText:
            actor.chatText && actor.chatTimer > 0 ? actor.chatText : undefined,
          chatColor:
            actor.chatColor && actor.chatTimer > 0 ? actor.chatColor : undefined,
        });
      });

      // --- 거대 장난감 비치볼 물리 & 회전 업데이트 ---
      if (isPhotoPose) {
        // 단체 사진 촬영 시 중앙 아바타 얼굴을 가리지 않도록 앞쪽 옆으로 살며시 이동
        ballX += (-2.55 - ballX) * Math.min(1, dt * 5);
        ballZ += (2.35 - ballZ) * Math.min(1, dt * 5);
        ballVx = 0;
        ballVz = 0;
      } else {
        ballX += ballVx * dt;
        ballZ += ballVz * dt;

        // 굴러가는 방향과 회전 연동
        beachBallSpinner.rotation.x += (ballVz * dt) / BEACH_BALL_RADIUS;
        beachBallSpinner.rotation.z -= (ballVx * dt) / BEACH_BALL_RADIUS;

        // 수직 통통 바운스
        if (ballY > BEACH_BALL_RADIUS || ballVy > 0) {
          ballVy -= 22 * dt;
          ballY += ballVy * dt;
          if (ballY <= BEACH_BALL_RADIUS) {
            ballY = BEACH_BALL_RADIUS;
            if (Math.abs(ballVy) > 1.1) {
              ballVy = -ballVy * 0.52;
            } else {
              ballVy = 0;
            }
          }
        }

        // 마찰 감속
        const friction = Math.exp(-2.05 * dt);
        ballVx *= friction;
        ballVz *= friction;
        const ballSpeed = Math.hypot(ballVx, ballVz);
        if (ballSpeed < 0.03) {
          ballVx = 0;
          ballVz = 0;
        } else if (ballSpeed > 1.35) {
          ballDustTimer -= dt;
          if (ballDustTimer <= 0) {
            ballDustTimer = 0.16;
            particles.spawnDustPuff(new THREE.Vector3(ballX, 0.06, ballZ));
          }
        }

        // 운동장 안전 경계 (x: [-4.2, 4.2], z: [-2.4, 3.2]) 반사 + 먼지 퍼프
        let hitBoundary = false;
        if (ballX < -4.2) {
          ballX = -4.2;
          ballVx = Math.abs(ballVx) * 0.78;
          hitBoundary = true;
        } else if (ballX > 4.2) {
          ballX = 4.2;
          ballVx = -Math.abs(ballVx) * 0.78;
          hitBoundary = true;
        }
        if (ballZ < -2.4) {
          ballZ = -2.4;
          ballVz = Math.abs(ballVz) * 0.78;
          hitBoundary = true;
        } else if (ballZ > 3.2) {
          ballZ = 3.2;
          ballVz = -Math.abs(ballVz) * 0.78;
          hitBoundary = true;
        }
        if (hitBoundary) {
          particles.spawnDustPuff(new THREE.Vector3(ballX, 0.08, ballZ), true);
        }
      }
      beachBallGroup.position.set(ballX, ballY, ballZ);

      physicsWorld.step(dt);
      particles.update(dt);
      renderer.render(scene, camera);

      // 동일 프레임 직후 3D 캔버스 추출 -> 폴라로이드 기념사진 합성 및 즉시 다운로드!
      if (captureTriggerRef.current > lastCapturedTrigger) {
        lastCapturedTrigger = captureTriggerRef.current;
        const starsNow = praiseStarsRef.current;
        captureAndDownloadPolaroid(
          renderer.domElement,
          playersRef.current,
          getDreamTreeLevel(starsNow),
          starsNow,
        );
        onPhotoCapturedRef.current?.();
      }

      if (now - lastTagSync > 55) {
        lastTagSync = now;
        setNameTags(nextTags);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      detachResize();
      for (const actor of actors.values()) {
        actor.rig.cancelFaceLoad();
        disposeObject3D(actor.rig.root);
      }
      actors.clear();
      particles.dispose();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [actionQueueRef]);

  return (
    <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-[24px] border-[4px] border-[#1e293b] bg-gradient-to-b from-[#7DD3FC] via-[#E0F2FE] to-[#DCFCE7] shadow-[0_8px_0_#1e293b]">
      <div ref={containerRef} className="h-full w-full" />

      {/* 좌측 상단: 우리반 꿈나무 레벨 · 칭찬 별 플로팅 Toy Block 뱃지 (이모지 0개) */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 rounded-full border-[3px] border-[#1e293b] bg-white/95 px-3.5 py-1.5 shadow-[0_4px_0_#1e293b]">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1e293b] bg-[#FEF08A]">
          <Sparkles className="h-3.5 w-3.5 text-[#D97706]" strokeWidth={2.6} aria-hidden="true" />
        </span>
        <span className="font-jua text-sm text-[#1e293b] sm:text-base">
          우리반 꿈나무 Lv.{currentTreeLevel} · 칭찬 별 {safePraiseStars}개
        </span>
        <Star
          className="h-4 w-4 fill-[#FACC15] text-[#1e293b]"
          strokeWidth={2.4}
          aria-hidden="true"
        />
      </div>

      {/* 3D 아바타 머리 위 실시간 이름표 + 빠른 말풍선 + 감정 말풍선 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {nameTags.map((tag) => (
          <div
            key={tag.id}
            className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center gap-1"
            style={{ left: `${tag.xPct}%`, top: `${tag.yPct}%` }}
          >
            {tag.chatText && (
              <div
                className="animate-pop-in relative rounded-[18px] border-[3px] border-[#1e293b] px-3.5 py-1 font-jua text-sm whitespace-nowrap text-[#1e293b] shadow-[0_4px_0_#1e293b] sm:text-base"
                style={{ backgroundColor: tag.chatColor ?? '#FEF08A' }}
              >
                <span>{tag.chatText}</span>
              </div>
            )}
            {tag.emoteLabel && !tag.chatText && (
              <span className="animate-pop-in rounded-full border-[2.5px] border-[#1e293b] bg-white px-3 py-0.5 font-jua text-sm whitespace-nowrap text-[#1e293b] shadow-[0_3px_0_#1e293b]">
                {tag.emoteLabel}
              </span>
            )}
            <span
              className={`rounded-full border-[2.5px] border-[#1e293b] px-2.5 py-0.5 font-jua text-sm whitespace-nowrap shadow-[0_3px_0_#1e293b] ${
                tag.isAi
                  ? 'bg-[#FEF08A] text-[#1e293b]'
                  : 'bg-white text-[#1e293b]'
              }`}
            >
              {tag.name}
            </span>
          </div>
        ))}
      </div>

      {/* 입장 대기 안내 (학생 0명일 때) */}
      {players.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <div className="animate-bubble-gentle-float rounded-[24px] border-[4px] border-[#1e293b] bg-white/95 px-6 py-3.5 text-center shadow-[0_6px_0_#1e293b]">
            <p className="font-jua text-xl text-[#1e293b] sm:text-2xl">
              학생들이 방 번호로 들어오면 하늘에서 퐁퐁 떨어져요!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
