import * as THREE from 'three';
import type { AvatarEquipment, StudentProfile } from '../../domain/types';

export interface Avatar3DRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
  /** 얼굴 텍스처 로딩이 완료되면 resolve되는 Promise (스냅샷 촬영 대기용) */
  faceReady: Promise<void>;
  cancelFaceLoad: () => void;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const materials = Array.isArray(obj.material)
        ? obj.material
        : [obj.material];
      for (const mat of materials) {
        if (!mat) continue;
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose();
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

function createFaceTexture(photoDataUrl: string | null): {
  texture: THREE.CanvasTexture;
  ready: Promise<void>;
  cancel: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const drawDefaultFace = () => {
    if (!ctx) return;
    ctx.fillStyle = '#FFF2E2';
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.moveTo(0, 86);
    ctx.quadraticCurveTo(128, 30, 256, 86);
    ctx.lineTo(256, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(90, 134, 14, 0, Math.PI * 2);
    ctx.arc(166, 134, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(85, 129, 4.5, 0, Math.PI * 2);
    ctx.arc(161, 129, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(217, 72, 38, 0.28)';
    ctx.beginPath();
    ctx.ellipse(62, 162, 18, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(194, 162, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(98, 178);
    ctx.quadraticCurveTo(128, 206, 158, 178);
    ctx.stroke();
  };

  drawDefaultFace();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let cancelled = false;
  if (!photoDataUrl) {
    return {
      texture,
      ready: Promise.resolve(),
      cancel: () => {
        cancelled = true;
      },
    };
  }

  const ready = new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (!cancelled && ctx) {
        ctx.fillStyle = '#FFF2E2';
        ctx.fillRect(0, 0, 256, 256);
        const crop = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - crop) / 2;
        const sy = (img.naturalHeight - crop) / 2;
        ctx.drawImage(img, sx, sy, crop, crop, 0, 0, 256, 256);
        texture.needsUpdate = true;
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = photoDataUrl;
  });

  return {
    texture,
    ready,
    cancel: () => {
      cancelled = true;
    },
  };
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
  } else if (itemId === 'rh-icecream') {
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
                : '#334155';

  const shoeColor =
    equipment.bottom === 'bottom-space'
      ? '#0284C7'
      : equipment.bottom === 'bottom-knight'
        ? '#F59E0B'
        : equipment.bottom === 'bottom-skirt'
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

  if (equipment.bottom === 'bottom-skirt') {
    const skirt = new THREE.Mesh(
      new THREE.ConeGeometry(0.54, 0.42, 22),
      makeStandardMat('#EC4899'),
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
          : equipment.top === 'top-princess'
            ? '#F472B6'
            : equipment.top === 'top-space'
              ? '#F1F5F9'
              : equipment.top === 'top-wizard'
                ? '#5B21B6'
                : equipment.top === 'top-knight'
                  ? '#64748B'
                  : student.shirtColor || '#3B82F6';

  const torsoGeo =
    equipment.top === 'top-princess' || equipment.top === 'top-wizard'
      ? new THREE.CylinderGeometry(0.32, 0.52, 0.74, 22)
      : new THREE.CapsuleGeometry(0.36, 0.34, 12, 20);
  const torso = new THREE.Mesh(torsoGeo, makeStandardMat(topColor));
  torso.position.y = 0.88;
  root.add(torso);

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

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), makeStandardMat('#FFE4C4'));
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

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), makeStandardMat('#FFE4C4'));
  lHand.position.set(0.16, -0.34, 0.05);
  leftArmPivot.add(lHand);

  const lProp = buildLeftHandProp3D(equipment.leftHand);
  lProp.position.set(0.16, -0.32, 0.1);
  leftArmPivot.add(lProp);
  root.add(leftArmPivot);

  // 4. 큰 3D 대두 머리 + 얼굴 텍스처 + 귀 + 모자
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.78, 0);

  const headSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 32, 28),
    makeStandardMat('#FFE9D4', { roughness: 0.6 }),
  );
  headSphere.scale.set(0.96, 1.02, 0.92);
  headGroup.add(headSphere);

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.635, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
    makeStandardMat('#27272A', { roughness: 0.8 }),
  );
  backHair.rotation.x = -0.38;
  headGroup.add(backHair);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 14),
      makeStandardMat('#FFE0C2'),
    );
    ear.position.set(side * 0.58, -0.02, 0.02);
    headGroup.add(ear);
  }

  const faceTex = createFaceTexture(student.photoDataUrl);
  const facePlaneMat = new THREE.MeshBasicMaterial({ map: faceTex.texture });
  const facePlate = new THREE.Mesh(
    new THREE.CircleGeometry(0.54, 36),
    facePlaneMat,
  );
  facePlate.position.set(0, -0.02, 0.575);
  headGroup.add(facePlate);

  const faceBorder = new THREE.Mesh(
    new THREE.TorusGeometry(0.545, 0.024, 10, 36),
    makeStandardMat('#FFFFFF'),
  );
  faceBorder.position.set(0, -0.02, 0.572);
  headGroup.add(faceBorder);

  const hatGroup = buildHatMesh(equipment.hat);
  headGroup.add(hatGroup);

  root.add(headGroup);

  return {
    root,
    headGroup,
    rightArmPivot,
    leftArmPivot,
    leftLegGroup,
    rightLegGroup,
    faceReady: faceTex.ready,
    cancelFaceLoad: faceTex.cancel,
  };
}
