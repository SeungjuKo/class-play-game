import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw } from 'lucide-react';
import type { AvatarEquipment, StudentProfile } from '../domain/types';
import { StudentAvatar } from './StudentAvatar';

interface Avatar3DViewerProps {
  student: StudentProfile;
  equipment: AvatarEquipment;
  jumpTrigger?: number;
  height?: number;
}

function disposeObject3D(root: THREE.Object3D): void {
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

function makeMat(
  color: string | number,
  options?: { roughness?: number; metalness?: number; transparent?: boolean; opacity?: number },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options?.roughness ?? 0.55,
    metalness: options?.metalness ?? 0.08,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
  });
}

/**
 * 학생 얼굴 사진(또는 기본 귀여운 눈·코·입)을 256x256 CanvasTexture로 생성
 */
function createFaceTexture(
  photoDataUrl: string | null,
  onReady: (tex: THREE.CanvasTexture) => void,
): () => void {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const drawDefaultFace = () => {
    if (!ctx) return;
    ctx.fillStyle = '#FFF2E2';
    ctx.fillRect(0, 0, 256, 256);

    // 앞머리
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.moveTo(0, 86);
    ctx.quadraticCurveTo(128, 30, 256, 86);
    ctx.lineTo(256, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    // 눈
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(90, 134, 14, 0, Math.PI * 2);
    ctx.arc(166, 134, 14, 0, Math.PI * 2);
    ctx.fill();

    // 눈 반짝이
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(85, 129, 4.5, 0, Math.PI * 2);
    ctx.arc(161, 129, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 볼터치
    ctx.fillStyle = 'rgba(217, 72, 38, 0.28)';
    ctx.beginPath();
    ctx.ellipse(62, 162, 18, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(194, 162, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 미소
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
  onReady(texture);

  let cancelled = false;
  if (photoDataUrl) {
    const img = new Image();
    img.onload = () => {
      if (cancelled || !ctx) return;
      ctx.fillStyle = '#FFF2E2';
      ctx.fillRect(0, 0, 256, 256);
      const crop = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - crop) / 2;
      const sy = (img.naturalHeight - crop) / 2;
      ctx.drawImage(img, sx, sy, crop, crop, 0, 0, 256, 256);
      texture.needsUpdate = true;
    };
    img.src = photoDataUrl;
  }

  return () => {
    cancelled = true;
  };
}

/** 3D 모자·머리장식 8종 빌더 */
function buildHatMesh(hatId: string): THREE.Group {
  const g = new THREE.Group();
  if (!hatId || hatId === 'hat-none') return g;

  if (hatId === 'hat-crown') {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.38, 0.2, 18),
      makeMat('#FACC15', { metalness: 0.45, roughness: 0.3 }),
    );
    band.position.y = 0.64;
    g.add(band);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.045, 10, 24),
      makeMat('#EF4444'),
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.56;
    g.add(trim);

    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.22, 6),
        makeMat('#FACC15', { metalness: 0.45, roughness: 0.3 }),
      );
      spike.position.set(Math.cos(ang) * 0.34, 0.82, Math.sin(ang) * 0.34);
      g.add(spike);
    }
    const gem = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      makeMat('#EF4444', { roughness: 0.2 }),
    );
    gem.position.set(0, 0.67, 0.41);
    g.add(gem);
  } else if (hatId === 'hat-cat') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.34, 4),
        makeMat('#F97316'),
      );
      ear.position.set(side * 0.36, 0.62, 0.04);
      ear.rotation.z = -side * 0.35;
      g.add(ear);

      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.2, 4),
        makeMat('#FED7AA'),
      );
      inner.position.set(side * 0.36, 0.6, 0.11);
      inner.rotation.z = -side * 0.35;
      g.add(inner);
    }
  } else if (hatId === 'hat-glasses') {
    const frameMat = makeMat('#1E293B', { roughness: 0.35 });
    const lensMat = makeMat('#93C5FD', { transparent: true, opacity: 0.32 });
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
      makeMat('#5B21B6'),
    );
    brim.position.y = 0.56;
    g.add(brim);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.88, 20),
      makeMat('#6D28D9'),
    );
    cone.position.y = 0.98;
    cone.rotation.z = -0.12;
    g.add(cone);

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11),
      makeMat('#FDE047', { roughness: 0.3 }),
    );
    star.position.set(0, 0.86, 0.36);
    g.add(star);
  } else if (hatId === 'hat-ribbon') {
    const pinkMat = makeMat('#EC4899');
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 8), pinkMat);
      wing.position.set(side * 0.24, 0.66, 0.14);
      wing.rotation.z = side * (Math.PI / 2);
      g.add(wing);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), makeMat('#FBCFE8'));
    knot.position.set(0, 0.66, 0.16);
    g.add(knot);
  } else if (hatId === 'hat-pirate') {
    const hatBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.66, 0.32, 16),
      makeMat('#1E293B'),
    );
    hatBody.position.y = 0.66;
    g.add(hatBody);

    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.045, 10, 24),
      makeMat('#F59E0B', { metalness: 0.4 }),
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.54;
    g.add(goldRim);

    const badge = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 12, 12),
      makeMat('#F59E0B'),
    );
    badge.position.set(0, 0.68, 0.55);
    g.add(badge);
  } else if (hatId === 'hat-astronaut-helmet') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.74, 24, 24),
      makeMat('#38BDF8', { transparent: true, opacity: 0.24, roughness: 0.15 }),
    );
    g.add(dome);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.06, 12, 24),
      makeMat('#E2E8F0'),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.45;
    g.add(ring);

    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8),
      makeMat('#18181B'),
    );
    ant.position.set(0.32, 0.72, 0);
    g.add(ant);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), makeMat('#D94826'));
    tip.position.set(0.32, 0.88, 0);
    g.add(tip);
  } else if (hatId === 'hat-dino') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.67, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      makeMat('#16A34A'),
    );
    hood.position.y = 0.04;
    g.add(hood);

    for (let i = 0; i < 3; i += 1) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 5), makeMat('#FACC15'));
      fin.position.set(0, 0.74 - i * 0.08, 0.12 - i * 0.26);
      fin.rotation.x = -i * 0.35;
      g.add(fin);
    }
  }

  return g;
}

/** 오른손 3D 소품 7종 빌더 */
function buildRightHandProp3D(itemId: string): THREE.Group {
  const g = new THREE.Group();
  if (!itemId || itemId === 'rh-none') return g;

  if (itemId === 'rh-sword-wood' || itemId === 'rh-sword-gold') {
    const isGold = itemId === 'rh-sword-gold';
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.68, 0.04),
      makeMat(isGold ? '#FACC15' : '#B45309', {
        metalness: isGold ? 0.55 : 0.1,
        roughness: isGold ? 0.25 : 0.65,
      }),
    );
    blade.position.y = 0.42;
    g.add(blade);

    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.08, 0.08),
      makeMat(isGold ? '#38BDF8' : '#FDE68A'),
    );
    guard.position.y = 0.08;
    g.add(guard);

    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.18, 8),
      makeMat(isGold ? '#D94826' : '#78350F'),
    );
    grip.position.y = -0.04;
    g.add(grip);
  } else if (itemId === 'rh-wand') {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.58, 10),
      makeMat('#EC4899'),
    );
    stick.position.y = 0.26;
    g.add(stick);

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      makeMat('#FACC15', { metalness: 0.35, roughness: 0.25 }),
    );
    star.position.y = 0.58;
    g.add(star);
  } else if (itemId === 'rh-icecream') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 12), makeMat('#F59E0B'));
    cone.rotation.x = Math.PI;
    cone.position.y = 0.14;
    g.add(cone);

    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), makeMat('#FB7185'));
    scoop.position.y = 0.34;
    g.add(scoop);

    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), makeMat('#EF4444'));
    cherry.position.y = 0.51;
    g.add(cherry);
  } else if (itemId === 'rh-brush') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 10), makeMat('#A855F7'));
    handle.position.y = 0.18;
    g.add(handle);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 10), makeMat('#38BDF8'));
    tip.position.y = 0.5;
    g.add(tip);
  } else if (itemId === 'rh-guitar') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 14), makeMat('#DC2626'));
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.16, 0.05);
    g.add(body);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.05), makeMat('#F8FAFC'));
    neck.position.set(0, 0.52, 0.05);
    g.add(neck);
  } else if (itemId === 'rh-trophy') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.1, 0.24, 14),
      makeMat('#F59E0B', { metalness: 0.5, roughness: 0.25 }),
    );
    cup.position.y = 0.3;
    g.add(cup);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.22), makeMat('#18181B'));
    base.position.y = 0.1;
    g.add(base);
  }

  return g;
}

/** 왼손 3D 방패·소품 6종 빌더 */
function buildLeftHandProp3D(itemId: string): THREE.Group {
  const g = new THREE.Group();
  if (!itemId || itemId === 'lh-none') return g;

  if (itemId === 'lh-shield-wood' || itemId === 'lh-shield-star') {
    const isStar = itemId === 'lh-shield-star';
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8),
      makeMat(isStar ? '#1D4ED8' : '#A16207', { metalness: isStar ? 0.35 : 0.1 }),
    );
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0.06, 0.05, 0.12);
    g.add(shield);

    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11),
      makeMat(isStar ? '#FDE047' : '#E2E8F0'),
    );
    emblem.position.set(0.06, 0.05, 0.18);
    g.add(emblem);
  } else if (itemId === 'lh-balloon') {
    const stringMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6),
      makeMat('#18181B'),
    );
    stringMesh.position.y = 0.3;
    g.add(stringMesh);

    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 16),
      makeMat('#F43F5E', { roughness: 0.25 }),
    );
    balloon.scale.set(1, 1.15, 0.9);
    balloon.position.y = 0.72;
    g.add(balloon);
  } else if (itemId === 'lh-bear') {
    const bearMat = makeMat('#92400E');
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
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.08), makeMat('#2563EB'));
    book.position.set(0.04, 0.1, 0.08);
    book.rotation.y = -0.35;
    g.add(book);

    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), makeMat('#FACC15'));
    emblem.position.set(0.04, 0.1, 0.13);
    emblem.rotation.y = -0.35;
    g.add(emblem);
  } else if (itemId === 'lh-bag') {
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), makeMat('#D97706'));
    bag.scale.set(1, 1.15, 0.95);
    bag.position.set(0.04, -0.02, 0.05);
    g.add(bag);

    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 8, 14), makeMat('#FDE047'));
    tie.rotation.x = Math.PI / 2;
    tie.position.set(0.04, 0.15, 0.05);
    g.add(tie);
  }

  return g;
}

/**
 * Three.js 기반 3D 풀바디 아바타 뷰어
 * - 머리부터 발까지 3D 메쉬 + 5슬롯 장착 실시간 반영
 * - 마우스/터치 길게 눌러 360° 드래그 회전 + 관성 감속 + 정면 보기 버튼
 * - WebGL 미지원 환경에서는 2D StudentAvatar로 안전 폴백
 */
export function Avatar3DViewer({
  student,
  equipment,
  jumpTrigger = 0,
  height = 360,
}: Avatar3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);

  // 회전/관성/점프 애니메이션 상태 refs (React 리렌더 없이 60fps 구동)
  const rotYRef = useRef<number>(0);
  const rotXRef = useRef<number>(0.08);
  const velYRef = useRef<number>(0);
  const draggingRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const jumpProgressRef = useRef<number>(0);

  // jumpTrigger 증가 시 3D 점프 + 만세 + 360° 스핀 발동
  useEffect(() => {
    if (jumpTrigger > 0) {
      jumpProgressRef.current = 1.0;
    }
  }, [jumpTrigger]);

  // Three.js 씬 & 캐릭터 풀바디 빌드
  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(220, container.clientWidth || 300);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.38, 4.45);
    camera.lookAt(0, 1.02, 0);

    // 따뜻한 3점 조명
    const hemiLight = new THREE.HemisphereLight('#FFFDF8', '#DDD7CC', 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.1);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FBEAE5', 0.55);
    rimLight.position.set(-3, 3, -3);
    scene.add(rimLight);

    // 턴테이블 받침대 그룹 (회전 가능)
    const pivotGroup = new THREE.Group();
    scene.add(pivotGroup);

    // 바닥 원형 턴테이블 받침대
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.2, 0.18, 36),
      makeMat('#EFECE4', { roughness: 0.7 }),
    );
    pedestal.position.y = -0.09;
    pivotGroup.add(pedestal);

    const pedestalRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.14, 0.04, 12, 36),
      makeMat('#D94826', { roughness: 0.4 }),
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.0;
    pivotGroup.add(pedestalRing);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 28),
      makeMat('#18181B', { transparent: true, opacity: 0.16 }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.01;
    pivotGroup.add(shadowDisc);

    // 캐릭터 루트 그룹 (숨쉬기 & 점프 적용)
    const characterGroup = new THREE.Group();
    pivotGroup.add(characterGroup);

    // ==================== 1. 하의 · 다리 · 신발 ====================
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
        makeMat(bottomColor),
      );
      legMesh.position.y = -0.22;
      legG.add(legMesh);

      const shoe = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 12),
        makeMat(shoeColor, { roughness: 0.4 }),
      );
      shoe.scale.set(1.0, 0.72, 1.38);
      shoe.position.set(0, -0.43, 0.06);
      legG.add(shoe);
    }
    characterGroup.add(leftLegGroup, rightLegGroup);

    // 별빛 주름 치마
    if (equipment.bottom === 'bottom-skirt') {
      const skirt = new THREE.Mesh(
        new THREE.ConeGeometry(0.54, 0.42, 22),
        makeMat('#EC4899'),
      );
      skirt.position.y = 0.56;
      characterGroup.add(skirt);
    }

    // ==================== 2. 상의 몸통 ====================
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
    const torso = new THREE.Mesh(torsoGeo, makeMat(topColor));
    torso.position.y = 0.88;
    characterGroup.add(torso);

    // 의상별 3D 디테일
    if (equipment.top === 'top-knight') {
      for (const s of [-1, 1]) {
        const pad = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 12, 12),
          makeMat('#94A3B8', { metalness: 0.55, roughness: 0.3 }),
        );
        pad.position.set(s * 0.42, 1.12, 0);
        characterGroup.add(pad);
      }
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.76, 0.06),
        makeMat('#D94826'),
      );
      cape.position.set(0, 0.82, -0.36);
      cape.rotation.x = 0.14;
      characterGroup.add(cape);
    } else if (equipment.top === 'top-space') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.24), makeMat('#CBD5E1'));
      pack.position.set(0, 0.92, -0.38);
      characterGroup.add(pack);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), makeMat('#FFFFFF'));
      panel.position.set(0, 0.96, 0.36);
      characterGroup.add(panel);
    } else if (equipment.top === 'top-chef') {
      const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.06, 10, 20),
        makeMat('#EF4444'),
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 1.2;
      characterGroup.add(scarf);
    } else if (equipment.top === 'top-explorer') {
      const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.24), makeMat('#B45309'));
      backpack.position.set(0, 0.92, -0.36);
      characterGroup.add(backpack);
    } else if (equipment.top === 'top-sport') {
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.375, 0.375, 0.12, 20),
        makeMat('#FACC15'),
      );
      stripe.position.y = 0.94;
      characterGroup.add(stripe);
    } else if (equipment.top === 'top-wizard') {
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.08), makeMat('#FDE047'));
      sash.position.set(0, 0.88, 0.42);
      characterGroup.add(sash);
    }

    // ==================== 3. 양팔 + 오른손/왼손 3D 소품 ====================
    // 화면 기준 왼쪽 팔 = 캐릭터의 오른손(rightHand)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(-0.44, 1.08, 0);

    const rArmMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.28, 8, 12),
      makeMat(topColor),
    );
    rArmMesh.position.set(-0.08, -0.18, 0);
    rArmMesh.rotation.z = -0.35;
    rightArmPivot.add(rArmMesh);

    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), makeMat('#FFE4C4'));
    rHand.position.set(-0.16, -0.34, 0.05);
    rightArmPivot.add(rHand);

    const rProp = buildRightHandProp3D(equipment.rightHand);
    rProp.position.set(-0.16, -0.32, 0.1);
    rightArmPivot.add(rProp);
    characterGroup.add(rightArmPivot);

    // 화면 기준 오른쪽 팔 = 캐릭터의 왼손(leftHand)
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(0.44, 1.08, 0);

    const lArmMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.28, 8, 12),
      makeMat(topColor),
    );
    lArmMesh.position.set(0.08, -0.18, 0);
    lArmMesh.rotation.z = 0.35;
    leftArmPivot.add(lArmMesh);

    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), makeMat('#FFE4C4'));
    lHand.position.set(0.16, -0.34, 0.05);
    leftArmPivot.add(lHand);

    const lProp = buildLeftHandProp3D(equipment.leftHand);
    lProp.position.set(0.16, -0.32, 0.1);
    leftArmPivot.add(lProp);
    characterGroup.add(leftArmPivot);

    // ==================== 4. 큰 3D 대두 머리 + 실제 얼굴 텍스처 + 귀 + 모자 ====================
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.78, 0);

    // 3D 머리 구체 (살구색 + 뒷머리 캡)
    const headSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 32, 28),
      makeMat('#FFE9D4', { roughness: 0.6 }),
    );
    headSphere.scale.set(0.96, 1.02, 0.92);
    headGroup.add(headSphere);

    // 뒷머리 3D 캡
    const backHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.635, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      makeMat('#27272A', { roughness: 0.8 }),
    );
    backHair.rotation.x = -0.38;
    headGroup.add(backHair);

    // 양쪽 귀여운 3D 귀
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 14, 14),
        makeMat('#FFE0C2'),
      );
      ear.position.set(side * 0.58, -0.02, 0.02);
      headGroup.add(ear);
    }

    // 정면 얼굴 플레이트 (실제 학생 얼굴 사진 매핑)
    const facePlaneMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const facePlate = new THREE.Mesh(
      new THREE.CircleGeometry(0.54, 36),
      facePlaneMat,
    );
    facePlate.position.set(0, -0.02, 0.575);
    headGroup.add(facePlate);

    // 얼굴 흰색 테두리 링
    const faceBorder = new THREE.Mesh(
      new THREE.TorusGeometry(0.545, 0.024, 10, 36),
      makeMat('#FFFFFF'),
    );
    faceBorder.position.set(0, -0.02, 0.572);
    headGroup.add(faceBorder);

    const cancelFaceLoad = createFaceTexture(student.photoDataUrl, (tex) => {
      facePlaneMat.map = tex;
      facePlaneMat.needsUpdate = true;
    });

    // 3D 모자 장착
    const hatGroup = buildHatMesh(equipment.hat);
    headGroup.add(hatGroup);

    characterGroup.add(headGroup);

    // 리사이즈 대응
    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(220, container.clientWidth || 300);
      camera.aspect = nextW / height;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, height);
    };
    window.addEventListener('resize', handleResize);

    // 60fps 애니메이션 루프
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const t = clock.getElapsedTime();

      // 관성 회전 감속
      if (!draggingRef.current) {
        rotYRef.current += velYRef.current;
        velYRef.current *= 0.92;
        if (Math.abs(velYRef.current) < 0.0004) {
          velYRef.current = 0;
        }
      }

      // 점프 & 스핀 애니메이션
      let jumpY = 0;
      let spinOffset = 0;
      let cheerAmount = 0;

      if (jumpProgressRef.current > 0) {
        jumpProgressRef.current = Math.max(0, jumpProgressRef.current - 0.022);
        const p = 1 - jumpProgressRef.current;
        jumpY = Math.sin(p * Math.PI) * 0.62;
        spinOffset = p * Math.PI * 2;
        cheerAmount = Math.sin(p * Math.PI);
      }

      pivotGroup.rotation.y = rotYRef.current + spinOffset;
      pivotGroup.rotation.x = rotXRef.current;

      // 평상시 숨쉬기 & 팔 흔들기
      const breathe = Math.sin(t * 2.8) * 0.035;
      characterGroup.position.y = jumpY + Math.max(0, breathe);

      const armSwing = Math.sin(t * 3.1) * 0.16;
      rightArmPivot.rotation.z = armSwing + cheerAmount * 2.1;
      leftArmPivot.rotation.z = -armSwing - cheerAmount * 2.1;

      leftLegGroup.rotation.x = Math.sin(t * 3.1) * 0.12;
      rightLegGroup.rotation.x = -Math.sin(t * 3.1) * 0.12;

      headGroup.rotation.z = Math.sin(t * 2.0) * 0.045;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      cancelFaceLoad();
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [student.photoDataUrl, student.shirtColor, equipment, height, webglFailed]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    velYRef.current = 0;
    draggingRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    rotYRef.current += dx * 0.014;
    velYRef.current = dx * 0.012;
    rotXRef.current = Math.max(-0.35, Math.min(0.45, rotXRef.current + dy * 0.008));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current?.pointerId === e.pointerId) {
      draggingRef.current = null;
    }
  };

  const handleResetView = () => {
    rotYRef.current = 0;
    rotXRef.current = 0.08;
    velYRef.current = 0;
  };

  // WebGL 미지원 환경(jsdom 등) 안전 2D 폴백
  if (webglFailed) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] p-4"
        style={{ height }}
      >
        <StudentAvatar
          student={{ ...student, equipment }}
          size={140}
          mood={jumpTrigger > 0 ? 'excited' : 'idle'}
        />
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded border border-[var(--border)] bg-[var(--bg)] select-none"
      style={{ height }}
    >
      {/* 3D 드래그 캔버스 래퍼 */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label={`${student.name} 3D 아바타 뷰어 (드래그하여 회전)`}
      />

      {/* 우측 상단 정면 보기 버튼 */}
      <button
        type="button"
        onClick={handleResetView}
        className="absolute top-2.5 right-2.5 z-10 inline-flex h-8 items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 text-xs font-extrabold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
      >
        <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
        <span>정면 보기</span>
      </button>

      {/* 하단 360° 회전 안내 배지 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center px-2">
        <span className="rounded border border-[var(--border)] bg-[var(--surface)]/92 px-2.5 py-1 text-[11px] font-bold text-[var(--muted)]">
          마우스나 손가락으로 길게 눌러 360° 돌려보세요
        </span>
      </div>
    </div>
  );
}
