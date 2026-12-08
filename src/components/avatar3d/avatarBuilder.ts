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

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * 실제 아이 얼굴 입체 굴곡을 3D 스컬프팅한 두상 지오메트리
 * - 계란형 두상 비율 + 전면 반구 코 콧대/양볼/눈가 안와/입가·턱선 릴리프
 * - 앞면 정점은 사진 정중앙에 맞물리는 전면 투영 UV, 뒷면은 순수 피부 외곽 UV로 매핑
 */
function buildSculptedHeadGeometry(): THREE.SphereGeometry {
  const radius = 0.62;
  const geo = new THREE.SphereGeometry(radius, 56, 42);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const ny = y / radius; // -1 ~ 1
    // 이마는 둥글고 턱쪽(y < 0)은 부드럽게 모아지는 계란형 비율
    const jawTaper =
      ny < 0
        ? 1 - 0.14 * Math.pow(-ny, 1.55)
        : 1 + 0.025 * Math.sin(ny * Math.PI);

    const sx = x * 0.96 * jawTaper;
    const sy = y * 1.03;
    let sz = z * 0.94;

    // 전면 반구(z > 0) 해부학 릴리프 스컬프팅
    if (sz > 0) {
      const frontWeight = Math.min(1, sz / (radius * 0.45));

      // 코 콧대/코끝 돌출
      const nose =
        0.072 *
        Math.exp(
          -Math.pow(sx / 0.1, 2) - Math.pow((sy + 0.02) / 0.13, 2),
        );

      // 양쪽 통통한 볼 돌출
      const cheekL =
        0.044 *
        Math.exp(
          -Math.pow((sx + 0.24) / 0.15, 2) - Math.pow((sy + 0.07) / 0.14, 2),
        );
      const cheekR =
        0.044 *
        Math.exp(
          -Math.pow((sx - 0.24) / 0.15, 2) - Math.pow((sy + 0.07) / 0.14, 2),
        );

      // 눈가 미세 안와 오목함
      const eyeL =
        -0.022 *
        Math.exp(
          -Math.pow((sx + 0.2) / 0.11, 2) - Math.pow((sy - 0.09) / 0.08, 2),
        );
      const eyeR =
        -0.022 *
        Math.exp(
          -Math.pow((sx - 0.2) / 0.11, 2) - Math.pow((sy - 0.09) / 0.08, 2),
        );

      // 입가·턱선 부드러운 볼륨
      const mouth =
        0.018 *
        Math.exp(
          -Math.pow(sx / 0.15, 2) - Math.pow((sy + 0.21) / 0.07, 2),
        );
      const chin =
        0.026 *
        Math.exp(
          -Math.pow(sx / 0.18, 2) - Math.pow((sy + 0.36) / 0.12, 2),
        );

      sz += frontWeight * (nose + cheekL + cheekR + eyeL + eyeR + mouth + chin);
    }

    pos.setXYZ(i, sx, sy, sz);

    // 전면 투영 구면 UV (뒷면은 외곽 순수 피부 톤 영역으로 매핑해 뒤통수 비침 방지)
    if (z >= 0) {
      const u = Math.max(0.02, Math.min(0.98, 0.5 + sx / (radius * 1.62)));
      const v = Math.max(0.02, Math.min(0.98, 0.5 + sy / (radius * 1.66)));
      uv.setXY(i, u, v);
    } else {
      uv.setXY(i, 0.03, 0.03);
    }
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * 업로드 사진에서 피부 톤(skinHex)과 머리색(hairHex)을 자동 추출한다.
 */
function extractPhotoPalette(img: HTMLImageElement): {
  skinHex: string;
  hairHex: string;
} {
  const sampleSize = 128;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleSize;
  sampleCanvas.height = sampleSize;
  const sCtx = sampleCanvas.getContext('2d');
  if (!sCtx) {
    return { skinHex: '#FFE4C4', hairHex: '#27272A' };
  }

  const crop = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - crop) / 2;
  const sy = (img.naturalHeight - crop) / 2;
  sCtx.drawImage(img, sx, sy, crop, crop, 0, 0, sampleSize, sampleSize);

  const imgData = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;

  // 1) 피부 톤 추출: 이마·양볼 중앙 영역(x: 26~74%, y: 34~68%)
  let skinR = 0;
  let skinG = 0;
  let skinB = 0;
  let skinCount = 0;
  for (let y = Math.floor(sampleSize * 0.34); y < Math.floor(sampleSize * 0.68); y += 2) {
    for (let x = Math.floor(sampleSize * 0.26); x < Math.floor(sampleSize * 0.74); x += 2) {
      const idx = (y * sampleSize + x) * 4;
      const a = imgData[idx + 3];
      if (a < 180) continue;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // 너무 어두운 눈동자/그림자나 완전 흰 반사광 제외
      if (lum > 75 && lum < 245 && r >= g - 12) {
        skinR += r;
        skinG += g;
        skinB += b;
        skinCount += 1;
      }
    }
  }

  const skinHex =
    skinCount > 20
      ? rgbToHex(skinR / skinCount, skinG / skinCount, skinB / skinCount)
      : '#FFE4C4';

  // 2) 머리색 추출: 상단 중앙 영역(x: 28~72%, y: 4~22%)
  let hairR = 0;
  let hairG = 0;
  let hairB = 0;
  let hairCount = 0;
  for (let y = Math.floor(sampleSize * 0.04); y < Math.floor(sampleSize * 0.22); y += 2) {
    for (let x = Math.floor(sampleSize * 0.28); x < Math.floor(sampleSize * 0.72); x += 2) {
      const idx = (y * sampleSize + x) * 4;
      const a = imgData[idx + 3];
      if (a < 180) continue;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 155) {
        hairR += r;
        hairG += g;
        hairB += b;
        hairCount += 1;
      }
    }
  }

  const hairHex =
    hairCount > 15
      ? rgbToHex(hairR / hairCount, hairG / hairCount, hairB / hairCount)
      : '#27272A';

  return { skinHex, hairHex };
}

/**
 * 512x512 Color Texture (방사형 소프트 페더링 블렌딩) + 512x512 Bump Texture 생성
 */
function createSculptedHeadTextures(
  photoDataUrl: string | null,
  onPaletteExtracted?: (palette: { skinHex: string; hairHex: string }) => void,
): {
  colorTexture: THREE.CanvasTexture;
  bumpTexture: THREE.CanvasTexture;
  ready: Promise<void>;
  cancel: () => void;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  const drawDefaultFace = () => {
    if (colorCtx) {
      colorCtx.fillStyle = '#FFE8D2';
      colorCtx.fillRect(0, 0, size, size);

      // 귀여운 앞머리
      colorCtx.fillStyle = '#27272A';
      colorCtx.beginPath();
      colorCtx.moveTo(0, 148);
      colorCtx.quadraticCurveTo(256, 70, size, 148);
      colorCtx.lineTo(size, 0);
      colorCtx.lineTo(0, 0);
      colorCtx.closePath();
      colorCtx.fill();

      // 눈
      colorCtx.fillStyle = '#18181B';
      colorCtx.beginPath();
      colorCtx.arc(182, 246, 24, 0, Math.PI * 2);
      colorCtx.arc(330, 246, 24, 0, Math.PI * 2);
      colorCtx.fill();

      colorCtx.fillStyle = '#FFFFFF';
      colorCtx.beginPath();
      colorCtx.arc(174, 238, 8, 0, Math.PI * 2);
      colorCtx.arc(322, 238, 8, 0, Math.PI * 2);
      colorCtx.fill();

      // 볼터치
      colorCtx.fillStyle = 'rgba(217, 72, 38, 0.25)';
      colorCtx.beginPath();
      colorCtx.ellipse(134, 304, 34, 18, 0, 0, Math.PI * 2);
      colorCtx.ellipse(378, 304, 34, 18, 0, 0, Math.PI * 2);
      colorCtx.fill();

      // 미소
      colorCtx.strokeStyle = '#18181B';
      colorCtx.lineWidth = 14;
      colorCtx.lineCap = 'round';
      colorCtx.beginPath();
      colorCtx.moveTo(202, 342);
      colorCtx.quadraticCurveTo(256, 392, 310, 342);
      colorCtx.stroke();
    }

    if (bumpCtx) {
      bumpCtx.fillStyle = '#808080';
      bumpCtx.fillRect(0, 0, size, size);
    }
  };

  drawDefaultFace();

  const colorTexture = new THREE.CanvasTexture(colorCanvas);
  colorTexture.colorSpace = THREE.SRGBColorSpace;
  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);

  let cancelled = false;
  if (!photoDataUrl) {
    return {
      colorTexture,
      bumpTexture,
      ready: Promise.resolve(),
      cancel: () => {
        cancelled = true;
      },
    };
  }

  const ready = new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (!cancelled && colorCtx && bumpCtx) {
        const palette = extractPhotoPalette(img);
        onPaletteExtracted?.(palette);

        const crop = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - crop) / 2;
        const sy = (img.naturalHeight - crop) / 2;

        // 오프스크린 캔버스에 사진 크롭 후 외곽 18% 방사형 알파 소프트 페더링 적용
        const softCanvas = document.createElement('canvas');
        softCanvas.width = size;
        softCanvas.height = size;
        const softCtx = softCanvas.getContext('2d');

        if (softCtx) {
          softCtx.drawImage(img, sx, sy, crop, crop, 0, 0, size, size);
          softCtx.globalCompositeOperation = 'destination-in';
          const grad = softCtx.createRadialGradient(
            size / 2,
            size / 2,
            size * 0.36,
            size / 2,
            size / 2,
            size * 0.49,
          );
          grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
          grad.addColorStop(0.76, 'rgba(255, 255, 255, 1)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          softCtx.fillStyle = grad;
          softCtx.fillRect(0, 0, size, size);

          // Color Canvas: 피부색 베이스 + 소프트 블렌딩 얼굴 합성 (가면 경계선 0%)
          colorCtx.fillStyle = palette.skinHex;
          colorCtx.fillRect(0, 0, size, size);
          colorCtx.drawImage(softCanvas, 0, 0);

          // Bump Canvas: 사진 명암을 부드러운 그레이스케일로 변환
          bumpCtx.fillStyle = '#808080';
          bumpCtx.fillRect(0, 0, size, size);
          bumpCtx.save();
          bumpCtx.filter = 'grayscale(100%) blur(2px) contrast(115%)';
          bumpCtx.globalAlpha = 0.75;
          bumpCtx.drawImage(softCanvas, 0, 0);
          bumpCtx.restore();
        }

        colorTexture.needsUpdate = true;
        bumpTexture.needsUpdate = true;
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = photoDataUrl;
  });

  return {
    colorTexture,
    bumpTexture,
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

  // 피부 톤/머리색 공유 재질 (사진 로드 시 아이 실제 피부색·머리색으로 자동 동기화!)
  const handMat = makeStandardMat('#FFE4C4', { roughness: 0.62 });
  const earMat = makeStandardMat('#FFE0C2', { roughness: 0.64 });
  const neckMat = makeStandardMat('#FFE0C2', { roughness: 0.64 });
  const backHairMat = makeStandardMat('#27272A', { roughness: 0.8 });

  // 목 연결부
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.18, 0.24, 14),
    neckMat,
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

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), handMat);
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

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), handMat);
  lHand.position.set(0.16, -0.34, 0.05);
  leftArmPivot.add(lHand);

  const lProp = buildLeftHandProp3D(equipment.leftHand);
  lProp.position.set(0.16, -0.32, 0.1);
  leftArmPivot.add(lProp);
  root.add(leftArmPivot);

  // 4. 실제 3D 조각 두상 (Sculpted 3D Head — 2D 평면 가면 완전 제거!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.78, 0);

  const headTextures = createSculptedHeadTextures(
    student.photoDataUrl,
    ({ skinHex, hairHex }) => {
      handMat.color.set(skinHex);
      earMat.color.set(skinHex);
      neckMat.color.set(skinHex);
      backHairMat.color.set(hairHex);
    },
  );

  const sculptedHeadGeo = buildSculptedHeadGeometry();
  const sculptedHeadMat = new THREE.MeshStandardMaterial({
    map: headTextures.colorTexture,
    bumpMap: headTextures.bumpTexture,
    bumpScale: 0.022,
    roughness: 0.64,
    metalness: 0.02,
  });
  const sculptedHeadMesh = new THREE.Mesh(sculptedHeadGeo, sculptedHeadMat);
  headGroup.add(sculptedHeadMesh);

  // 3D 뒷머리/옆머리 헤어캡 (아이 실제 머리색 자동 동기화)
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.635, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.56),
    backHairMat,
  );
  backHair.rotation.x = -0.42;
  backHair.position.set(0, 0.02, -0.04);
  headGroup.add(backHair);

  // 3D 양쪽 귀 (아이 실제 피부색 자동 동기화)
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 14, 14),
      earMat,
    );
    ear.scale.set(0.75, 1.05, 0.72);
    ear.position.set(side * 0.57, -0.02, 0.01);
    headGroup.add(ear);
  }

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
    faceReady: headTextures.ready,
    cancelFaceLoad: headTextures.cancel,
  };
}
