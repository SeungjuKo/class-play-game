import * as THREE from 'three';
import { getDefaultAvatarTraits } from '../../data/avatarAnalyzer';
import type {
  AvatarEquipment,
  AvatarEyeStyle,
  AvatarHairStyle,
  AvatarMouthStyle,
  AvatarNoseStyle,
  ParametricAvatarTraits,
  StudentProfile,
} from '../../domain/types';
import {
  loadNormalizedGlbAvatar,
  type GlbMotionState,
  type NormalizedGlbAvatar,
} from './glbAvatarLoader';

export type AvatarExpression = 'idle' | 'jump' | 'happy' | 'hit' | 'blink';

export interface Avatar3DRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
  /** 실시간 3D 표정 변경 (idle / jump / happy / hit / blink) */
  setExpression: (expr: AvatarExpression) => void;
  /** Procedural 파츠는 0ms, Custom GLB는 로드 및 Auto-Normalize 완료 시 resolve */
  faceReady: Promise<void>;
  cancelFaceLoad: () => void;
  /** 커스텀 .glb 아바타 모드 여부 */
  isGlb: boolean;
  /** 커스텀 .glb 아바타 애니메이션/폴백 모션 1프레임 갱신 */
  updateGlbMotion: (dt: number, state: GlbMotionState) => void;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.userData?.sharedGlbAsset) {
        return;
      }
      obj.geometry?.dispose();
      const materials = Array.isArray(obj.material)
        ? obj.material
        : [obj.material];
      for (const mat of materials) {
        if (!mat) continue;
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose();
        }
        if ('bumpMap' in mat && mat.bumpMap instanceof THREE.Texture) {
          mat.bumpMap.dispose();
        }
        mat.dispose();
      }
    }
  });
}

export function makeStandardMat(
  color: string | number,
  options?: {
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: string | number;
    emissiveIntensity?: number;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options?.roughness ?? 0.52,
    metalness: options?.metalness ?? 0.08,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
    ...(options?.emissive !== undefined
      ? {
          emissive: options.emissive,
          emissiveIntensity: options.emissiveIntensity ?? 0.4,
        }
      : {}),
  });
}

/**
 * 모듈형 3D 눈 생성 (round / happy / sparkle / wide)
 */
function build3DEye(style: AvatarEyeStyle, side: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  const darkMat = makeStandardMat('#18181B', { roughness: 0.25 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  if (style === 'happy') {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.024, 8, 16, Math.PI),
      darkMat,
    );
    arc.position.y = -0.02;
    g.add(arc);
  } else if (style === 'wide') {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), whiteMat);
    sclera.scale.set(1, 1.08, 0.55);
    g.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), darkMat);
    pupil.scale.set(1, 1.05, 0.6);
    pupil.position.z = 0.04;
    g.add(pupil);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), whiteMat);
    shine.position.set(-0.024, 0.028, 0.078);
    g.add(shine);
  } else if (style === 'sparkle') {
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), darkMat);
    pupil.scale.set(1, 1.12, 0.62);
    g.add(pupil);

    const shineBig = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), whiteMat);
    shineBig.position.set(-0.028, 0.036, 0.058);
    g.add(shineBig);

    const shineSmall = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), whiteMat);
    shineSmall.position.set(0.028, -0.024, 0.058);
    g.add(shineSmall);
  } else {
    // round (기본)
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), darkMat);
    pupil.scale.set(1, 1.05, 0.65);
    g.add(pupil);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), whiteMat);
    shine.position.set(-0.024, 0.026, 0.052);
    g.add(shine);
  }

  // 귀여운 3D 눈썹
  const brow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.018, 0.11, 4, 8),
    darkMat,
  );
  brow.rotation.z = Math.PI / 2 + side * -0.1;
  brow.position.set(0, 0.145, 0.01);
  g.add(brow);

  return g;
}

/**
 * 모듈형 3D 코 생성 (button / round / tiny)
 */
function build3DNose(style: AvatarNoseStyle, skinMat: THREE.Material): THREE.Mesh {
  const r = style === 'round' ? 0.068 : style === 'tiny' ? 0.038 : 0.052;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), skinMat);
  nose.scale.set(1.05, 0.88, 1.1);
  return nose;
}

/**
 * 모듈형 3D 입 생성 (smile / grin / cat / open)
 */
function build3DMouth(style: AvatarMouthStyle): THREE.Group {
  const g = new THREE.Group();
  const darkMat = makeStandardMat('#18181B', { roughness: 0.4 });
  const coralMat = makeStandardMat('#EF4444', { roughness: 0.45 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  if (style === 'grin') {
    const inside = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.04, 16, 1, false, 0, Math.PI),
      coralMat,
    );
    inside.rotation.x = Math.PI / 2;
    inside.rotation.z = Math.PI;
    g.add(inside);

    const teeth = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.045, 0.045),
      whiteMat,
    );
    teeth.position.set(0, 0.02, 0.008);
    g.add(teeth);
  } else if (style === 'cat') {
    for (const s of [-1, 1]) {
      const half = new THREE.Mesh(
        new THREE.TorusGeometry(0.052, 0.018, 8, 12, Math.PI),
        darkMat,
      );
      half.rotation.z = Math.PI;
      half.position.set(s * 0.05, 0, 0);
      g.add(half);
    }
  } else if (style === 'open') {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), coralMat);
    o.scale.set(1.05, 1.15, 0.55);
    g.add(o);
  } else {
    // smile
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.022, 8, 16, Math.PI),
      darkMat,
    );
    arc.rotation.z = Math.PI;
    arc.position.y = 0.035;
    g.add(arc);
  }

  return g;
}

/**
 * 모듈형 3D 헤어스타일 6종 생성 (short / bob / curly / pigtails / spiky / bangs)
 */
function build3DHairStyle(style: AvatarHairStyle, hairColor: string): THREE.Group {
  const g = new THREE.Group();
  const hairMat = makeStandardMat(hairColor, { roughness: 0.72 });

  // 기본 상단/뒷머리 캡
  const mainCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.625, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  mainCap.rotation.x = -0.34;
  mainCap.position.set(0, 0.04, -0.04);
  g.add(mainCap);

  if (style === 'short') {
    for (const [bx, by, bz, rz] of [
      [-0.26, 0.36, 0.45, 0.25],
      [0, 0.41, 0.49, 0],
      [0.26, 0.36, 0.45, -0.25],
    ]) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 7), hairMat);
      tuft.position.set(bx, by, bz);
      tuft.rotation.x = Math.PI * 0.86;
      tuft.rotation.z = rz;
      g.add(tuft);
    }
  } else if (style === 'bob') {
    for (const s of [-1, 1]) {
      const sideVol = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.38, 8, 12), hairMat);
      sideVol.position.set(s * 0.52, -0.05, -0.06);
      sideVol.rotation.z = s * 0.14;
      g.add(sideVol);
    }
    const backBob = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.44, 18), hairMat);
    backBob.position.set(0, -0.14, -0.14);
    g.add(backBob);

    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.24), hairMat);
    bang.position.set(0, 0.36, 0.46);
    g.add(bang);
  } else if (style === 'curly') {
    const puffCoords = [
      [-0.44, 0.38, 0.22],
      [-0.22, 0.52, 0.3],
      [0, 0.58, 0.32],
      [0.22, 0.52, 0.3],
      [0.44, 0.38, 0.22],
      [-0.52, 0.14, 0.04],
      [0.52, 0.14, 0.04],
      [-0.42, 0.45, -0.18],
      [0, 0.58, -0.18],
      [0.42, 0.45, -0.18],
      [-0.36, 0.18, -0.45],
      [0.36, 0.18, -0.45],
    ];
    for (const [px, py, pz] of puffCoords) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), hairMat);
      puff.position.set(px, py, pz);
      g.add(puff);
    }
  } else if (style === 'pigtails') {
    const tieMat = makeStandardMat('#D94826', { roughness: 0.4 });
    for (const s of [-1, 1]) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 14), tieMat);
      tie.position.set(s * 0.62, 0.18, -0.08);
      tie.rotation.y = Math.PI / 2;
      g.add(tie);

      const tail1 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), hairMat);
      tail1.position.set(s * 0.76, 0.1, -0.12);
      g.add(tail1);

      const tail2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), hairMat);
      tail2.position.set(s * 0.82, -0.12, -0.14);
      g.add(tail2);
    }
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.22), hairMat);
    bang.position.set(0, 0.37, 0.46);
    g.add(bang);
  } else if (style === 'spiky') {
    const spikes = [
      [-0.32, 0.55, 0.26, 0.42, 0.4],
      [-0.14, 0.68, 0.22, 0.32, 0.18],
      [0.08, 0.72, 0.18, 0.22, -0.1],
      [0.3, 0.58, 0.24, 0.38, -0.38],
      [-0.24, 0.62, -0.16, -0.25, 0.32],
      [0.24, 0.62, -0.16, -0.25, -0.32],
      [0, 0.66, -0.24, -0.4, 0],
    ];
    for (const [sx, sy, sz, rx, rz] of spikes) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 6), hairMat);
      sp.position.set(sx, sy, sz);
      sp.rotation.set(rx, 0, rz);
      g.add(sp);
    }
  } else {
    // bangs (일자 앞머리 + 긴 뒷머리)
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.24), hairMat);
    bang.position.set(0, 0.36, 0.47);
    g.add(bang);

    const longBack = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.78, 0.36), hairMat);
    longBack.position.set(0, -0.24, -0.36);
    g.add(longBack);
  }

  return g;
}

/**
 * Parametric 안경 3D 파츠
 */
function build3DGlasses(color: string): THREE.Group {
  const g = new THREE.Group();
  const frameMat = makeStandardMat(color, { roughness: 0.35, metalness: 0.25 });
  const lensMat = makeStandardMat('#BAE6FD', {
    roughness: 0.1,
    transparent: true,
    opacity: 0.34,
  });

  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 8, 18), frameMat);
    rim.position.set(s * 0.21, 0.06, 0.59);
    g.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.135, 16), lensMat);
    lens.position.set(s * 0.21, 0.06, 0.585);
    g.add(lens);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.026), frameMat);
  bridge.position.set(0, 0.07, 0.59);
  g.add(bridge);

  return g;
}

function getFaceShapeScale(shape: ParametricAvatarTraits['faceShape']): [number, number, number] {
  if (shape === 'oval') return [0.92, 1.07, 0.94];
  if (shape === 'chubby') return [1.06, 0.96, 0.98];
  return [1.0, 1.0, 0.96];
}

function buildHatMesh(hatId: string): THREE.Group {
  const g = new THREE.Group();
  if (!hatId || hatId === 'hat-none') return g;

  if (hatId === 'hat-crown') {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.38, 0.2, 18),
      makeStandardMat('#FACC15', { metalness: 0.45, roughness: 0.3 }),
    );
    band.position.y = 0.64;
    g.add(band);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.045, 10, 24),
      makeStandardMat('#EF4444'),
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.56;
    g.add(trim);

    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.22, 6),
        makeStandardMat('#FACC15', { metalness: 0.45, roughness: 0.3 }),
      );
      spike.position.set(Math.cos(ang) * 0.34, 0.82, Math.sin(ang) * 0.34);
      g.add(spike);
    }
    const gem = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      makeStandardMat('#EF4444', { roughness: 0.2 }),
    );
    gem.position.set(0, 0.67, 0.41);
    g.add(gem);
  } else if (hatId === 'hat-bunny') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.42, 6, 10),
        makeStandardMat('#F8FAFC'),
      );
      ear.position.set(side * 0.24, 0.88, 0.02);
      ear.rotation.z = -side * 0.14;
      g.add(ear);
      const inner = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.055, 0.26, 6, 8),
        makeStandardMat('#F9A8D4'),
      );
      inner.position.set(side * 0.24, 0.87, 0.08);
      inner.rotation.z = -side * 0.14;
      g.add(inner);
    }
  } else if (hatId === 'hat-unicorn') {
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.56, 10),
      makeStandardMat('#FDE047', { metalness: 0.45, roughness: 0.2, emissive: '#FACC15', emissiveIntensity: 0.35 }),
    );
    horn.position.set(0, 0.9, 0.18);
    horn.rotation.x = 0.24;
    g.add(horn);
    for (const side of [-1, 1]) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        makeStandardMat(side === -1 ? '#F472B6' : '#A855F7'),
      );
      puff.position.set(side * 0.34, 0.66, 0.08);
      g.add(puff);
    }
  } else if (hatId === 'hat-angel') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.055, 10, 28),
      makeStandardMat('#FDE047', { emissive: '#FACC15', emissiveIntensity: 0.85, roughness: 0.15 }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.96;
    g.add(halo);
  } else if (hatId === 'hat-dragon') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      makeStandardMat('#DC2626', { metalness: 0.45, roughness: 0.28 }),
    );
    helm.position.y = 0.22;
    g.add(helm);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.48, 8),
        makeStandardMat('#FACC15', { metalness: 0.6, roughness: 0.2, emissive: '#F59E0B', emissiveIntensity: 0.35 }),
      );
      horn.position.set(side * 0.42, 0.84, 0.02);
      horn.rotation.z = -side * 0.42;
      g.add(horn);
    }
  } else if (hatId === 'hat-galaxy-crown') {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.4, 0.22, 18),
      makeStandardMat('#6366F1', { metalness: 0.6, roughness: 0.18, emissive: '#38BDF8', emissiveIntensity: 0.45 }),
    );
    band.position.y = 0.66;
    g.add(band);
    for (let i = 0; i < 6; i += 1) {
      const ang = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14),
        makeStandardMat(i % 2 === 0 ? '#38BDF8' : '#F472B6', { emissive: '#38BDF8', emissiveIntensity: 0.55, metalness: 0.5 }),
      );
      spike.position.set(Math.cos(ang) * 0.36, 0.88, Math.sin(ang) * 0.36);
      g.add(spike);
    }
  } else if (hatId === 'hat-cat') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.34, 4),
        makeStandardMat('#F97316'),
      );
      ear.position.set(side * 0.36, 0.62, 0.04);
      ear.rotation.z = -side * 0.35;
      g.add(ear);

      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.2, 4),
        makeStandardMat('#FED7AA'),
      );
      inner.position.set(side * 0.36, 0.6, 0.11);
      inner.rotation.z = -side * 0.35;
      g.add(inner);
    }
  } else if (hatId === 'hat-glasses') {
    const frameMat = makeStandardMat('#1E293B', { roughness: 0.35 });
    const lensMat = makeStandardMat('#93C5FD', { transparent: true, opacity: 0.32 });
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 10, 20), frameMat);
      rim.position.set(side * 0.2, 0.04, 0.61);
      g.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), lensMat);
      lens.position.set(side * 0.2, 0.04, 0.6);
      g.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.035), frameMat);
    bridge.position.set(0, 0.06, 0.61);
    g.add(bridge);
  } else if (hatId === 'hat-wizard') {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.78, 0.06, 24),
      makeStandardMat('#5B21B6'),
    );
    brim.position.y = 0.56;
    g.add(brim);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.88, 20),
      makeStandardMat('#6D28D9'),
    );
    cone.position.y = 0.98;
    cone.rotation.z = -0.12;
    g.add(cone);

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11),
      makeStandardMat('#FDE047', { roughness: 0.3 }),
    );
    star.position.set(0, 0.86, 0.36);
    g.add(star);
  } else if (hatId === 'hat-ribbon') {
    const pinkMat = makeStandardMat('#EC4899');
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 8), pinkMat);
      wing.position.set(side * 0.24, 0.66, 0.14);
      wing.rotation.z = side * (Math.PI / 2);
      g.add(wing);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), makeStandardMat('#FBCFE8'));
    knot.position.set(0, 0.66, 0.16);
    g.add(knot);
  } else if (hatId === 'hat-pirate') {
    const hatBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.66, 0.32, 16),
      makeStandardMat('#1E293B'),
    );
    hatBody.position.y = 0.66;
    g.add(hatBody);

    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.045, 10, 24),
      makeStandardMat('#F59E0B', { metalness: 0.4 }),
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.54;
    g.add(goldRim);

    const badge = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 12, 12),
      makeStandardMat('#F59E0B'),
    );
    badge.position.set(0, 0.68, 0.55);
    g.add(badge);
  } else if (hatId === 'hat-astronaut-helmet') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.74, 24, 24),
      makeStandardMat('#38BDF8', { transparent: true, opacity: 0.24, roughness: 0.15 }),
    );
    g.add(dome);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.06, 12, 24),
      makeStandardMat('#E2E8F0'),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.45;
    g.add(ring);

    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8),
      makeStandardMat('#18181B'),
    );
    ant.position.set(0.32, 0.72, 0);
    g.add(ant);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), makeStandardMat('#D94826'));
    tip.position.set(0.32, 0.88, 0);
    g.add(tip);
  } else if (hatId === 'hat-dino') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.67, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      makeStandardMat('#16A34A'),
    );
    hood.position.y = 0.04;
    g.add(hood);

    for (let i = 0; i < 3; i += 1) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 5), makeStandardMat('#FACC15'));
      fin.position.set(0, 0.74 - i * 0.08, 0.12 - i * 0.26);
      fin.rotation.x = -i * 0.35;
      g.add(fin);
    }
  } else if (hatId === 'hat-flower-crown') {
    const vine = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.045, 8, 24),
      makeStandardMat('#4ADE80'),
    );
    vine.rotation.x = Math.PI / 2;
    vine.position.y = 0.42;
    g.add(vine);
    const colors = ['#F472B6', '#FEF08A', '#FBCFE8', '#38BDF8', '#FB7185', '#FFFFFF'];
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 8),
        makeStandardMat(colors[i % colors.length], { roughness: 0.35 }),
      );
      flower.position.set(Math.cos(ang) * 0.56, 0.46, Math.sin(ang) * 0.56);
      g.add(flower);
    }
  } else if (hatId === 'hat-tiara') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.035, 8, 22, Math.PI),
      makeStandardMat('#FACC15', { metalness: 0.6, roughness: 0.2 }),
    );
    band.position.set(0, 0.44, 0.28);
    g.add(band);
    for (const [x, h] of [[-0.22, 0.18], [0, 0.3], [0.22, 0.18]] as const) {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, h, 5),
        makeStandardMat('#FACC15', { metalness: 0.6, roughness: 0.2 }),
      );
      spike.position.set(x, 0.52 + h * 0.45, 0.36);
      g.add(spike);
    }
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095),
      makeStandardMat('#EC4899', { emissive: '#F472B6', emissiveIntensity: 0.55 }),
    );
    gem.position.set(0, 0.64, 0.42);
    g.add(gem);
  } else if (hatId === 'hat-strawberry-beret') {
    const beret = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 18, 14),
      makeStandardMat('#FB7185', { roughness: 0.55 }),
    );
    beret.scale.set(1.12, 0.44, 1.08);
    beret.position.set(0.08, 0.58, -0.02);
    beret.rotation.z = -0.18;
    g.add(beret);
    const stem = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 6), makeStandardMat('#4ADE80'));
    stem.position.set(0.14, 0.85, -0.02);
    g.add(stem);
  } else if (hatId === 'hat-angel-halo') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.055, 10, 26),
      makeStandardMat('#FEF08A', { emissive: '#FACC15', emissiveIntensity: 0.85, roughness: 0.18 }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.88;
    g.add(halo);
  } else if (hatId === 'hat-butterfly-clip') {
    const clip = new THREE.Group();
    clip.position.set(0.38, 0.54, 0.28);
    clip.rotation.set(0.2, 0.3, -0.35);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        makeStandardMat('#C084FC', { emissive: '#E9D5FF', emissiveIntensity: 0.3 }),
      );
      wing.scale.set(1.2, 0.8, 0.3);
      wing.position.set(s * 0.14, 0.04, 0);
      clip.add(wing);
    }
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 4, 8), makeStandardMat('#FACC15'));
    clip.add(body);
    g.add(clip);
  }

  return g;
}

/**
 * 20종 얼굴 꾸미기 악세사리 3D 메쉬 빌더 (headGroup에 부착)
 */
function buildFaceAccessoryMesh(faceId: string | undefined, fz: number): THREE.Group {
  const g = new THREE.Group();
  if (!faceId || faceId === 'face-none') return g;

  const frontZ = 0.58 * fz;

  if (
    faceId === 'face-heart-glasses' ||
    faceId === 'face-star-glasses' ||
    faceId === 'face-round-glasses' ||
    faceId === 'face-cat-glasses' ||
    faceId === 'face-sun-glasses'
  ) {
    const frameColor =
      faceId === 'face-heart-glasses'
        ? '#EC4899'
        : faceId === 'face-star-glasses'
          ? '#FACC15'
          : faceId === 'face-cat-glasses'
            ? '#A855F7'
            : faceId === 'face-sun-glasses'
              ? '#0EA5E9'
              : '#D97706';
    const frameMat = makeStandardMat(frameColor, { metalness: 0.35, roughness: 0.25 });
    const lensMat = makeStandardMat(
      faceId === 'face-sun-glasses' ? '#1E293B' : '#FFFFFF',
      {
        transparent: true,
        opacity: faceId === 'face-sun-glasses' ? 0.72 : 0.28,
        roughness: 0.15,
      },
    );
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.025, 8, 20), frameMat);
      ring.position.set(s * 0.22, 0.06, frontZ + 0.04);
      g.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18), lensMat);
      lens.position.set(s * 0.22, 0.06, frontZ + 0.035);
      g.add(lens);
      if (faceId === 'face-cat-glasses') {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), frameMat);
        ear.position.set(s * 0.32, 0.2, frontZ + 0.04);
        ear.rotation.z = -s * 0.35;
        g.add(ear);
      }
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), frameMat);
    bridge.position.set(0, 0.08, frontZ + 0.04);
    g.add(bridge);
    return g;
  }

  if (faceId === 'face-monocle') {
    const goldMat = makeStandardMat('#F59E0B', { metalness: 0.65, roughness: 0.2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 8, 20), goldMat);
    ring.position.set(0.22, 0.06, frontZ + 0.05);
    g.add(ring);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.135, 18),
      makeStandardMat('#BAE6FD', { transparent: true, opacity: 0.35 }),
    );
    lens.position.set(0.22, 0.06, frontZ + 0.045);
    g.add(lens);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), goldMat);
    chain.position.set(0.36, -0.1, frontZ + 0.02);
    g.add(chain);
    return g;
  }

  if (faceId === 'face-butterfly-mask') {
    const maskMat = makeStandardMat('#A855F7', { emissive: '#F472B6', emissiveIntensity: 0.28 });
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), maskMat);
      wing.scale.set(1.3, 0.72, 0.22);
      wing.position.set(s * 0.24, 0.09, frontZ + 0.02);
      wing.rotation.z = s * 0.22;
      g.add(wing);
    }
    return g;
  }

  if (faceId === 'face-bandaid') {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.085, 0.03),
      makeStandardMat('#FB7185', { roughness: 0.5 }),
    );
    pad.position.set(0, -0.02, frontZ + 0.035);
    pad.rotation.z = 0.08;
    const center = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.075, 0.035),
      makeStandardMat('#FFFFFF'),
    );
    center.position.set(0, -0.02, frontZ + 0.038);
    center.rotation.z = 0.08;
    g.add(pad, center);
    return g;
  }

  if (faceId === 'face-cat-whiskers' || faceId === 'face-bunny-nose') {
    const noseColor = faceId === 'face-bunny-nose' ? '#F472B6' : '#1E293B';
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), makeStandardMat(noseColor));
    nose.position.set(0, -0.04, frontZ + 0.04);
    g.add(nose);
    const whiskerMat = makeStandardMat(faceId === 'face-bunny-nose' ? '#FFFFFF' : '#1E293B');
    for (const s of [-1, 1]) {
      for (const dy of [-0.04, 0.04]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.02), whiskerMat);
        w.position.set(s * 0.34, -0.08 + dy, frontZ - 0.02);
        w.rotation.z = s * dy * 2.2;
        g.add(w);
      }
    }
    return g;
  }

  if (faceId === 'face-crystal-bindi') {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075),
      makeStandardMat('#EC4899', { emissive: '#FEF08A', emissiveIntensity: 0.55 }),
    );
    gem.position.set(0, 0.28, frontZ + 0.01);
    g.add(gem);
    return g;
  }

  // 볼 스티커 / 볼터치 / 주근깨 / 진주 / 벚꽃 / 무지개 / 음표 / 천사날개
  const stickerColor =
    faceId === 'face-blush-peach'
      ? '#FDA4AF'
      : faceId === 'face-blush-heart'
        ? '#EC4899'
        : faceId === 'face-blush-star'
          ? '#FACC15'
          : faceId === 'face-freckles'
            ? '#D97706'
            : faceId === 'face-flower-cheek'
              ? '#F9A8D4'
              : faceId === 'face-rainbow-cheek'
                ? '#38BDF8'
                : faceId === 'face-pearl-drop'
                  ? '#FFFFFF'
                  : faceId === 'face-music-cheek'
                    ? '#8B5CF6'
                    : '#FFFFFF';

  const stickerMat = makeStandardMat(stickerColor, {
    emissive: faceId === 'face-blush-star' || faceId === 'face-pearl-drop' ? stickerColor : '#000000',
    emissiveIntensity: faceId === 'face-blush-star' || faceId === 'face-pearl-drop' ? 0.35 : 0,
    roughness: 0.3,
  });

  for (const s of [-1, 1]) {
    if (faceId === 'face-freckles') {
      for (const [dx, dy] of [[-0.05, 0], [0, -0.03], [0.05, 0.01]] as const) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), stickerMat);
        dot.position.set(s * 0.3 + dx, -0.09 + dy, frontZ - 0.03);
        g.add(dot);
      }
    } else if (faceId === 'face-rainbow-cheek') {
      for (const [i, col] of ['#FB7185', '#FACC15', '#38BDF8'].entries()) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.02), makeStandardMat(col));
        bar.position.set(s * 0.32, -0.06 - i * 0.032, frontZ - 0.02);
        g.add(bar);
      }
    } else if (faceId === 'face-angel-blush') {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), stickerMat);
      wing.scale.set(1.4, 0.7, 0.3);
      wing.position.set(s * 0.34, -0.08, frontZ - 0.02);
      wing.rotation.z = s * 0.3;
      g.add(wing);
    } else {
      const badge = new THREE.Mesh(
        faceId === 'face-blush-star'
          ? new THREE.OctahedronGeometry(0.07)
          : new THREE.SphereGeometry(faceId === 'face-pearl-drop' ? 0.045 : 0.085, 10, 8),
        stickerMat,
      );
      badge.scale.set(1.1, 0.9, 0.35);
      badge.position.set(
        s * 0.32,
        faceId === 'face-pearl-drop' ? -0.03 : -0.1,
        frontZ - 0.02,
      );
      g.add(badge);
    }
  }
  return g;
}

function buildRightHandProp3D(itemId: string): THREE.Group {
  const g = new THREE.Group();
  if (!itemId || itemId === 'rh-none') return g;

  if (itemId === 'rh-sword-wood' || itemId === 'rh-sword-gold') {
    const isGold = itemId === 'rh-sword-gold';
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.68, 0.04),
      makeStandardMat(isGold ? '#FACC15' : '#B45309', {
        metalness: isGold ? 0.55 : 0.1,
        roughness: isGold ? 0.25 : 0.65,
      }),
    );
    blade.position.y = 0.42;
    g.add(blade);

    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.08, 0.08),
      makeStandardMat(isGold ? '#38BDF8' : '#FDE68A'),
    );
    guard.position.y = 0.08;
    g.add(guard);

    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.18, 8),
      makeStandardMat(isGold ? '#D94826' : '#78350F'),
    );
    grip.position.y = -0.04;
    g.add(grip);
  } else if (itemId === 'rh-lollipop') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8), makeStandardMat('#FFFFFF'));
    stick.position.y = 0.2;
    g.add(stick);
    const candy = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 16), makeStandardMat('#F43F5E'));
    candy.rotation.x = Math.PI / 2;
    candy.position.y = 0.52;
    g.add(candy);
  } else if (itemId === 'rh-hammer') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.48, 8), makeStandardMat('#FACC15'));
    handle.position.y = 0.22;
    g.add(handle);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.44, 12), makeStandardMat('#EF4444'));
    head.rotation.z = Math.PI / 2;
    head.position.y = 0.5;
    g.add(head);
  } else if (itemId === 'rh-lightsaber') {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), makeStandardMat('#1E293B', { metalness: 0.6 }));
    grip.position.y = 0.02;
    g.add(grip);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.85, 10),
      makeStandardMat('#38BDF8', { emissive: '#38BDF8', emissiveIntensity: 1.2, roughness: 0.1 }),
    );
    beam.position.y = 0.54;
    g.add(beam);
  } else if (itemId === 'rh-dragon-staff') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 10), makeStandardMat('#92400E'));
    pole.position.y = 0.34;
    g.add(pole);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2),
      makeStandardMat('#DC2626', { emissive: '#F97316', emissiveIntensity: 0.85, metalness: 0.4 }),
    );
    orb.position.y = 0.74;
    g.add(orb);
  } else if (itemId === 'rh-galaxy-blade') {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.86, 0.05),
      makeStandardMat('#6366F1', { emissive: '#38BDF8', emissiveIntensity: 0.85, metalness: 0.65, roughness: 0.15 }),
    );
    blade.position.y = 0.5;
    g.add(blade);
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.09, 0.09),
      makeStandardMat('#FACC15', { metalness: 0.6, emissive: '#F59E0B', emissiveIntensity: 0.35 }),
    );
    guard.position.y = 0.08;
    g.add(guard);
  } else if (itemId === 'rh-wand') {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.58, 10),
      makeStandardMat('#EC4899'),
    );
    stick.position.y = 0.26;
    g.add(stick);

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      makeStandardMat('#FACC15', { metalness: 0.35, roughness: 0.25 }),
    );
    star.position.y = 0.58;
    g.add(star);
  } else if (itemId === 'rh-strawberry-icecream') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 12), makeStandardMat('#F59E0B'));
    cone.rotation.x = Math.PI;
    cone.position.y = 0.14;
    g.add(cone);

    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), makeStandardMat('#FB7185'));
    scoop.position.y = 0.34;
    g.add(scoop);

    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), makeStandardMat('#EF4444'));
    cherry.position.y = 0.51;
    g.add(cherry);
  } else if (itemId === 'rh-brush') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 10), makeStandardMat('#A855F7'));
    handle.position.y = 0.18;
    g.add(handle);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 10), makeStandardMat('#38BDF8'));
    tip.position.y = 0.5;
    g.add(tip);
  } else if (itemId === 'rh-guitar') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 14), makeStandardMat('#DC2626'));
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.16, 0.05);
    g.add(body);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.05), makeStandardMat('#F8FAFC'));
    neck.position.set(0, 0.52, 0.05);
    g.add(neck);
  } else if (itemId === 'rh-trophy') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.1, 0.24, 14),
      makeStandardMat('#F59E0B', { metalness: 0.5, roughness: 0.25 }),
    );
    cup.position.y = 0.3;
    g.add(cup);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.22), makeStandardMat('#18181B'));
    base.position.y = 0.1;
    g.add(base);
  } else if (itemId === 'rh-heart-wand') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 8), makeStandardMat('#FBCFE8'));
    stick.position.y = 0.24;
    const heart = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      makeStandardMat('#EC4899', { emissive: '#F472B6', emissiveIntensity: 0.5 }),
    );
    heart.position.y = 0.58;
    g.add(stick, heart);
  } else if (itemId === 'rh-flower-bouquet') {
    const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 10), makeStandardMat('#FEF08A'));
    wrap.rotation.x = Math.PI;
    wrap.position.y = 0.22;
    g.add(wrap);
    for (const [x, z, col] of [[-0.08, 0, '#FB7185'], [0.08, 0, '#F472B6'], [0, 0.07, '#FACC15']] as const) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), makeStandardMat(col));
      f.position.set(x, 0.42, z);
      g.add(f);
    }
  } else if (itemId === 'rh-strawberry-icecream') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 10), makeStandardMat('#F59E0B'));
    cone.rotation.x = Math.PI;
    cone.position.y = 0.2;
    const scoop1 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), makeStandardMat('#F472B6'));
    scoop1.position.y = 0.38;
    const scoop2 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), makeStandardMat('#FFFBEB'));
    scoop2.position.y = 0.52;
    g.add(cone, scoop1, scoop2);
  } else if (itemId === 'rh-ribbon-mic') {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.32, 10), makeStandardMat('#A855F7'));
    grip.position.y = 0.18;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 10),
      makeStandardMat('#F472B6', { metalness: 0.45, roughness: 0.25 }),
    );
    head.position.y = 0.4;
    g.add(grip, head);
  } else if (itemId === 'rh-rainbow-ribbon') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8), makeStandardMat('#FFFFFF'));
    pole.position.y = 0.24;
    const ribbon = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.04, 8, 20, Math.PI * 1.4),
      makeStandardMat('#38BDF8', { emissive: '#F472B6', emissiveIntensity: 0.45 }),
    );
    ribbon.position.set(0.12, 0.62, 0);
    g.add(pole, ribbon);
  }

  return g;
}

function buildLeftHandProp3D(itemId: string): THREE.Group {
  const g = new THREE.Group();
  if (!itemId || itemId === 'lh-none') return g;

  if (itemId === 'lh-shield-wood' || itemId === 'lh-shield-star') {
    const isStar = itemId === 'lh-shield-star';
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8),
      makeStandardMat(isStar ? '#1D4ED8' : '#A16207', { metalness: isStar ? 0.35 : 0.1 }),
    );
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0.06, 0.05, 0.12);
    g.add(shield);

    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11),
      makeStandardMat(isStar ? '#FDE047' : '#E2E8F0'),
    );
    emblem.position.set(0.06, 0.05, 0.18);
    g.add(emblem);
  } else if (itemId === 'lh-donut') {
    const donut = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.08, 10, 20), makeStandardMat('#F472B6'));
    donut.position.set(0.06, 0.06, 0.1);
    g.add(donut);
  } else if (itemId === 'lh-cat-plush') {
    const cat = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), makeStandardMat('#FACC15', { metalness: 0.25 }));
    cat.position.set(0.06, 0.08, 0.08);
    g.add(cat);
  } else if (itemId === 'lh-crystal-orb') {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 16),
      makeStandardMat('#A855F7', { emissive: '#38BDF8', emissiveIntensity: 0.7, roughness: 0.12 }),
    );
    orb.position.set(0.06, 0.1, 0.1);
    g.add(orb);
  } else if (itemId === 'lh-dragon-shield' || itemId === 'lh-phoenix-wing') {
    const isPhoenix = itemId === 'lh-phoenix-wing';
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.09, 8),
      makeStandardMat(isPhoenix ? '#F97316' : '#B91C1C', {
        metalness: 0.55,
        emissive: isPhoenix ? '#FACC15' : '#DC2626',
        emissiveIntensity: 0.45,
      }),
    );
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0.06, 0.06, 0.14);
    g.add(shield);
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14),
      makeStandardMat('#FEF08A', { emissive: '#FACC15', emissiveIntensity: 0.75 }),
    );
    core.position.set(0.06, 0.06, 0.21);
    g.add(core);
  } else if (itemId === 'lh-balloon') {
    const stringMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6),
      makeStandardMat('#18181B'),
    );
    stringMesh.position.y = 0.3;
    g.add(stringMesh);

    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 16),
      makeStandardMat('#F43F5E', { roughness: 0.25 }),
    );
    balloon.scale.set(1, 1.15, 0.9);
    balloon.position.y = 0.72;
    g.add(balloon);
  } else if (itemId === 'lh-bear') {
    const bearMat = makeStandardMat('#92400E');
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), bearMat);
    head.position.set(0.04, 0.2, 0.06);
    g.add(head);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), bearMat);
    body.position.set(0.04, 0.0, 0.06);
    g.add(body);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), bearMat);
      ear.position.set(0.04 + s * 0.11, 0.32, 0.06);
      g.add(ear);
    }
  } else if (itemId === 'lh-book') {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.08), makeStandardMat('#2563EB'));
    book.position.set(0.04, 0.1, 0.08);
    book.rotation.y = -0.35;
    g.add(book);

    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), makeStandardMat('#FACC15'));
    emblem.position.set(0.04, 0.1, 0.13);
    emblem.rotation.y = -0.35;
    g.add(emblem);
  } else if (itemId === 'lh-bag') {
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), makeStandardMat('#D97706'));
    bag.scale.set(1, 1.15, 0.95);
    bag.position.set(0.04, -0.02, 0.05);
    g.add(bag);

    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 8, 14), makeStandardMat('#FDE047'));
    tie.rotation.x = Math.PI / 2;
    tie.position.set(0.04, 0.15, 0.05);
    g.add(tie);
  } else if (itemId === 'lh-bunny-plush' || itemId === 'lh-bear-plush') {
    const c = itemId === 'lh-bunny-plush' ? '#FBCFE8' : '#FDE68A';
    const mat = makeStandardMat(c, { roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mat);
    body.position.set(0.04, 0.04, 0.06);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat);
    head.position.set(0.04, 0.22, 0.06);
    g.add(body, head);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(
        itemId === 'lh-bunny-plush'
          ? new THREE.CapsuleGeometry(0.035, 0.14, 4, 8)
          : new THREE.SphereGeometry(0.05, 8, 8),
        mat,
      );
      ear.position.set(0.04 + s * 0.07, itemId === 'lh-bunny-plush' ? 0.38 : 0.32, 0.06);
      g.add(ear);
    }
  } else if (itemId === 'lh-ribbon-bag' || itemId === 'lh-flower-basket') {
    const col = itemId === 'lh-ribbon-bag' ? '#EC4899' : '#F59E0B';
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.14), makeStandardMat(col));
    box.position.set(0.04, -0.02, 0.06);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 16, Math.PI), makeStandardMat('#FEF08A'));
    handle.position.set(0.04, 0.08, 0.06);
    g.add(box, handle);
  } else if (itemId === 'lh-magic-mirror') {
    const frame = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.03, 8, 20),
      makeStandardMat('#FACC15', { metalness: 0.55, roughness: 0.2 }),
    );
    frame.position.set(0.04, 0.24, 0.06);
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 18),
      makeStandardMat('#BAE6FD', { emissive: '#38BDF8', emissiveIntensity: 0.35 }),
    );
    glass.position.set(0.04, 0.24, 0.065);
    g.add(frame, glass);
  }

  return g;
}

/**
 * 공용 Three.js 3D 풀바디 아바타 빌더
 * - Avatar3DViewer, avatarSnapshotCache, TowerDefenseStage 등에서 재사용
 */
export function build3DAvatarRig({
  student,
  equipment,
}: {
  student: StudentProfile;
  equipment: AvatarEquipment;
}): Avatar3DRig {
  const root = new THREE.Group();

  // 1. 하의 · 다리 · 신발
  const bottomColor =
    equipment.bottom === 'bottom-jeans'
      ? '#1D4ED8'
      : equipment.bottom === 'bottom-track'
        ? '#0F172A'
        : equipment.bottom === 'bottom-overalls'
          ? '#2563EB'
          : equipment.bottom === 'bottom-skirt'
            ? '#EC4899'
            : equipment.bottom === 'bottom-space'
              ? '#CBD5E1'
              : equipment.bottom === 'bottom-knight'
                ? '#475569'
                : equipment.bottom === 'bottom-ninja'
                  ? '#1E293B'
                  : equipment.bottom === 'bottom-roller'
                    ? '#EC4899'
                    : equipment.bottom === 'bottom-angel'
                      ? '#F8FAFC'
                      : equipment.bottom === 'bottom-dragon'
                        ? '#DC2626'
                        : equipment.bottom === 'bottom-galaxy'
                          ? '#312E81'
                          : '#334155';

  const shoeColor =
    equipment.bottom === 'bottom-space' || equipment.bottom === 'bottom-galaxy'
      ? '#38BDF8'
      : equipment.bottom === 'bottom-knight' || equipment.bottom === 'bottom-dragon' || equipment.bottom === 'bottom-angel'
        ? '#FACC15'
        : equipment.bottom === 'bottom-skirt' || equipment.bottom === 'bottom-roller'
          ? '#EC4899'
          : equipment.bottom === 'bottom-track'
            ? '#22C55E'
            : '#18181B';

  const leftLegGroup = new THREE.Group();
  leftLegGroup.position.set(-0.2, 0.52, 0);
  const rightLegGroup = new THREE.Group();
  rightLegGroup.position.set(0.2, 0.52, 0);

  for (const legG of [leftLegGroup, rightLegGroup]) {
    const legMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.24, 8, 12),
      makeStandardMat(bottomColor),
    );
    legMesh.position.y = -0.22;
    legG.add(legMesh);

    const shoe = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 12),
      makeStandardMat(shoeColor, { roughness: 0.4 }),
    );
    shoe.scale.set(1.0, 0.72, 1.38);
    shoe.position.set(0, -0.43, 0.06);
    legG.add(shoe);
  }
  root.add(leftLegGroup, rightLegGroup);

  if (
    equipment.bottom === 'bottom-skirt' ||
    equipment.bottom === 'bottom-pink-tutu' ||
    equipment.bottom === 'bottom-lace-skirt' ||
    equipment.bottom === 'bottom-star-pleats' ||
    equipment.bottom === 'bottom-heart-overall' ||
    equipment.bottom === 'bottom-rainbow-skirt'
  ) {
    const skirtColor =
      equipment.bottom === 'bottom-pink-tutu'
        ? '#F472B6'
        : equipment.bottom === 'bottom-lace-skirt'
          ? '#FFFFFF'
          : equipment.bottom === 'bottom-star-pleats'
            ? '#A78BFA'
            : equipment.bottom === 'bottom-heart-overall'
              ? '#FB7185'
              : equipment.bottom === 'bottom-rainbow-skirt'
                ? '#38BDF8'
                : '#EC4899';
    const skirt = new THREE.Mesh(
      new THREE.ConeGeometry(equipment.bottom === 'bottom-pink-tutu' ? 0.62 : 0.54, 0.44, 22),
      makeStandardMat(skirtColor, { roughness: 0.45 }),
    );
    skirt.position.y = 0.56;
    root.add(skirt);
  }

  // 2. 상의 몸통
  const topColor =
    equipment.top === 'top-sport'
      ? '#EF4444'
      : equipment.top === 'top-explorer'
        ? '#FDE68A'
        : equipment.top === 'top-chef'
          ? '#FFFFFF'
          : equipment.top === 'top-princess' || equipment.top === 'top-pink-dress'
            ? '#F472B6'
            : equipment.top === 'top-fairy-dress'
              ? '#C084FC'
              : equipment.top === 'top-strawberry-cardigan'
                ? '#FB7185'
                : equipment.top === 'top-sailor-ribbon'
                  ? '#38BDF8'
                  : equipment.top === 'top-pastel-knit'
                    ? '#34D399'
                    : equipment.top === 'top-space'
                      ? '#F1F5F9'
                      : equipment.top === 'top-wizard'
                        ? '#5B21B6'
                        : equipment.top === 'top-knight'
                          ? '#64748B'
                          : equipment.top === 'top-ninja'
                            ? '#1E293B'
                            : equipment.top === 'top-angel'
                              ? '#FFFFFF'
                              : equipment.top === 'top-dragon'
                                ? '#B91C1C'
                                : equipment.top === 'top-galaxy'
                                  ? '#312E81'
                                  : equipment.top === 'top-rainbow-hero'
                                    ? '#F43F5E'
                                    : student.shirtColor || '#3B82F6';

  const isLuxuryTop =
    equipment.top === 'top-angel' ||
    equipment.top === 'top-dragon' ||
    equipment.top === 'top-galaxy' ||
    equipment.top === 'top-rainbow-hero' ||
    equipment.top === 'top-fairy-dress';

  const torsoGeo =
    equipment.top === 'top-princess' ||
    equipment.top === 'top-wizard' ||
    equipment.top === 'top-pink-dress' ||
    equipment.top === 'top-fairy-dress'
      ? new THREE.CylinderGeometry(0.32, 0.54, 0.76, 22)
      : new THREE.CapsuleGeometry(0.36, 0.34, 12, 20);
  const torso = new THREE.Mesh(
    torsoGeo,
    makeStandardMat(topColor, isLuxuryTop ? { metalness: 0.35, roughness: 0.25, emissive: topColor, emissiveIntensity: 0.18 } : undefined),
  );
  torso.position.y = 0.88;
  root.add(torso);

  if (equipment.top === 'top-angel') {
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.34, 0.08),
        makeStandardMat('#FFFFFF', { emissive: '#FEF08A', emissiveIntensity: 0.45 }),
      );
      wing.position.set(s * 0.48, 1.0, -0.34);
      wing.rotation.y = s * 0.35;
      wing.rotation.z = s * 0.25;
      root.add(wing);
    }
  } else if (equipment.top === 'top-dragon' || equipment.top === 'top-rainbow-hero' || equipment.top === 'top-galaxy') {
    const capeColor =
      equipment.top === 'top-dragon'
        ? '#FACC15'
        : equipment.top === 'top-galaxy'
          ? '#38BDF8'
          : '#F43F5E';
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.86, 0.07),
      makeStandardMat(capeColor, { emissive: capeColor, emissiveIntensity: 0.35, metalness: 0.3 }),
    );
    cape.position.set(0, 0.82, -0.38);
    cape.rotation.x = 0.16;
    root.add(cape);
  }

  if (equipment.top === 'top-knight') {
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 12),
        makeStandardMat('#94A3B8', { metalness: 0.55, roughness: 0.3 }),
      );
      pad.position.set(s * 0.42, 1.12, 0);
      root.add(pad);
    }
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.76, 0.06),
      makeStandardMat('#D94826'),
    );
    cape.position.set(0, 0.82, -0.36);
    cape.rotation.x = 0.14;
    root.add(cape);
  } else if (equipment.top === 'top-space') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.24), makeStandardMat('#CBD5E1'));
    pack.position.set(0, 0.92, -0.38);
    root.add(pack);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), makeStandardMat('#FFFFFF'));
    panel.position.set(0, 0.96, 0.36);
    root.add(panel);
  } else if (equipment.top === 'top-chef') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.06, 10, 20),
      makeStandardMat('#EF4444'),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.2;
    root.add(scarf);
  } else if (equipment.top === 'top-explorer') {
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.24), makeStandardMat('#B45309'));
    backpack.position.set(0, 0.92, -0.36);
    root.add(backpack);
  } else if (equipment.top === 'top-sport') {
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.375, 0.375, 0.12, 20),
      makeStandardMat('#FACC15'),
    );
    stripe.position.y = 0.94;
    root.add(stripe);
  } else if (equipment.top === 'top-wizard') {
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.08), makeStandardMat('#FDE047'));
    sash.position.set(0, 0.88, 0.42);
    root.add(sash);
  }

  // Parametric 3D Mii 파라미터 로드 (없으면 학생 ID별 개성 기본값 사용)
  const traits: ParametricAvatarTraits =
    student.avatarTraits ?? getDefaultAvatarTraits(student.id);

  // 피부 톤 통일 재질 (머리·귀·목·양손 100% 동기화)
  const skinMat = makeStandardMat(traits.skinColor, { roughness: 0.58 });

  // 목 연결부
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.18, 0.24, 14),
    skinMat,
  );
  neck.position.set(0, 1.24, 0);
  root.add(neck);

  // 3. 양팔 + 소품
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.44, 1.08, 0);

  const rArmMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.1, 0.28, 8, 12),
    makeStandardMat(topColor),
  );
  rArmMesh.position.set(-0.08, -0.18, 0);
  rArmMesh.rotation.z = -0.35;
  rightArmPivot.add(rArmMesh);

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), skinMat);
  rHand.position.set(-0.16, -0.34, 0.05);
  rightArmPivot.add(rHand);

  const rProp = buildRightHandProp3D(equipment.rightHand);
  rProp.position.set(-0.16, -0.32, 0.1);
  rightArmPivot.add(rProp);
  root.add(rightArmPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.44, 1.08, 0);

  const lArmMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.1, 0.28, 8, 12),
    makeStandardMat(topColor),
  );
  lArmMesh.position.set(0.08, -0.18, 0);
  lArmMesh.rotation.z = 0.35;
  leftArmPivot.add(lArmMesh);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), skinMat);
  lHand.position.set(0.16, -0.34, 0.05);
  leftArmPivot.add(lHand);

  const lProp = buildLeftHandProp3D(equipment.leftHand);
  lProp.position.set(0.16, -0.32, 0.1);
  leftArmPivot.add(lProp);
  root.add(leftArmPivot);

  // 4. 100% 순수 Low-Poly Parametric 3D Mii 머리 조합
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.78, 0);

  const [fx, fy, fz] = getFaceShapeScale(traits.faceShape);
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 26, 20),
    skinMat,
  );
  headMesh.scale.set(fx, fy, fz);
  headGroup.add(headMesh);

  // 3D 양쪽 귀
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 14), skinMat);
    ear.scale.set(0.75, 1.05, 0.72);
    ear.position.set(side * (0.57 * fx), -0.02, 0.01);
    headGroup.add(ear);
  }

  // 모듈형 3D 눈 (좌/우)
  const baseEyeScale = Math.max(0.75, Math.min(1.3, traits.eyeScale || 1));
  const eyeOffsetX = 0.21 * Math.max(0.8, Math.min(1.25, traits.eyeSpacing || 1));

  const leftEyeGroup = build3DEye(traits.eyeStyle, -1);
  leftEyeGroup.position.set(-eyeOffsetX, 0.06, 0.54 * fz);
  leftEyeGroup.scale.setScalar(baseEyeScale);
  headGroup.add(leftEyeGroup);

  const rightEyeGroup = build3DEye(traits.eyeStyle, 1);
  rightEyeGroup.position.set(eyeOffsetX, 0.06, 0.54 * fz);
  rightEyeGroup.scale.setScalar(baseEyeScale);
  headGroup.add(rightEyeGroup);

  // 모듈형 3D 코
  const nose = build3DNose(traits.noseStyle, skinMat);
  nose.position.set(0, -0.04, 0.585 * fz);
  headGroup.add(nose);

  // 모듈형 3D 입
  const mouthGroup = build3DMouth(traits.mouthStyle);
  mouthGroup.position.set(0, -0.22, 0.54 * fz);
  headGroup.add(mouthGroup);

  // 양쪽 3D 볼터치
  if (traits.cheekBlush) {
    const blushMat = makeStandardMat('#FB7185', {
      roughness: 0.7,
      transparent: true,
      opacity: 0.42,
    });
    for (const s of [-1, 1]) {
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), blushMat);
      blush.scale.set(1.25, 0.7, 0.35);
      blush.position.set(s * 0.31, -0.09, 0.5 * fz);
      headGroup.add(blush);
    }
  }

  // 모듈형 3D 헤어스타일 6종
  const hairGroup = build3DHairStyle(traits.hairStyle, traits.hairColor);
  headGroup.add(hairGroup);

  // 안경 (상점 hat-glasses와 중복 방지)
  if (traits.hasGlasses && equipment.hat !== 'hat-glasses') {
    const glassesGroup = build3DGlasses(traits.glassesColor || '#1E293B');
    headGroup.add(glassesGroup);
  }

  // 상점 얼굴 꾸미기 악세사리 20종
  const faceAccGroup = buildFaceAccessoryMesh(equipment.face, fz);
  headGroup.add(faceAccGroup);

  // 상점 모자
  const hatGroup = buildHatMesh(equipment.hat);
  headGroup.add(hatGroup);

  root.add(headGroup);

  // 실시간 표정 애니메이션 메서드
  const setExpression = (expr: AvatarExpression) => {
    if (expr === 'jump') {
      leftEyeGroup.scale.set(1.16 * baseEyeScale, 1.24 * baseEyeScale, 1);
      rightEyeGroup.scale.set(1.16 * baseEyeScale, 1.24 * baseEyeScale, 1);
      mouthGroup.scale.set(1.1, 1.55, 1);
    } else if (expr === 'happy') {
      leftEyeGroup.scale.set(1.22 * baseEyeScale, 0.55 * baseEyeScale, 1);
      rightEyeGroup.scale.set(1.22 * baseEyeScale, 0.55 * baseEyeScale, 1);
      mouthGroup.scale.set(1.35, 1.3, 1);
    } else if (expr === 'hit') {
      leftEyeGroup.scale.set(1.15 * baseEyeScale, 0.25 * baseEyeScale, 1);
      rightEyeGroup.scale.set(1.15 * baseEyeScale, 0.25 * baseEyeScale, 1);
      mouthGroup.scale.set(0.82, 1.25, 1);
    } else if (expr === 'blink') {
      leftEyeGroup.scale.set(1.0 * baseEyeScale, 0.12 * baseEyeScale, 1);
      rightEyeGroup.scale.set(1.0 * baseEyeScale, 0.12 * baseEyeScale, 1);
      mouthGroup.scale.set(1, 1, 1);
    } else {
      leftEyeGroup.scale.set(baseEyeScale, baseEyeScale, 1);
      rightEyeGroup.scale.set(baseEyeScale, baseEyeScale, 1);
      mouthGroup.scale.set(1, 1, 1);
    }
  };

  // Custom .glb 하이브리드 로드: avatarMode === 'glb' && glbUrl 이 있으면 자동 정규화해 교체
  const isGlb = student.avatarMode === 'glb' && Boolean(student.glbUrl);
  let cancelled = false;
  let glbAvatar: NormalizedGlbAvatar | null = null;
  let faceReady: Promise<void> = Promise.resolve();

  if (isGlb && student.glbUrl) {
    const proceduralChildren = [...root.children];
    faceReady = loadNormalizedGlbAvatar(student.glbUrl).then((loaded) => {
      if (cancelled || !loaded) return;
      glbAvatar = loaded;
      for (const child of proceduralChildren) {
        child.visible = false;
      }
      root.add(loaded.group);
    });
  }

  return {
    root,
    headGroup,
    rightArmPivot,
    leftArmPivot,
    leftLegGroup,
    rightLegGroup,
    setExpression,
    faceReady,
    cancelFaceLoad: () => {
      cancelled = true;
    },
    isGlb,
    updateGlbMotion: (dt, state) => {
      glbAvatar?.updateMotion(dt, state);
    },
  };
}
