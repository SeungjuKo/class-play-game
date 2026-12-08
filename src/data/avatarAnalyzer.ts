import type {
  AvatarEyeStyle,
  AvatarFaceShape,
  AvatarHairStyle,
  AvatarMouthStyle,
  AvatarNoseStyle,
  ParametricAvatarTraits,
  StudentId,
} from '../domain/types';

/**
 * Parametric 3D Mii 아바타 특징 자동 추출기
 * - 초상권 보호를 위해 외부 서버 전송 없이 브라우저 오프스크린 Canvas(96×96)에서
 *   피부색·머리색·헤어스타일·얼굴형·안경·눈/코/입 비율을 추출한다.
 * - AvatarAnalyzerProvider 인터페이스를 통해 추후 Vision API 등으로 손쉽게 교체할 수 있다.
 */

export interface AvatarAnalyzerProvider {
  analyze(imageDataUrl: string): Promise<ParametricAvatarTraits>;
}

/** 따뜻하고 자연스러운 Mii 피부 톤 6종 */
export const SKIN_PALETTE: string[] = [
  '#FFEBD8',
  '#FFE0C2',
  '#F6CCA8',
  '#E5B28A',
  '#C98F67',
  '#9B6543',
];

/** 자연스럽고 선명한 Mii 머리색 6종 */
export const HAIR_PALETTE: string[] = [
  '#1E1B18',
  '#3B2820',
  '#6B4423',
  '#A16207',
  '#B45309',
  '#4C1D95',
];

const ANALYSIS_SIZE = 96;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbDist(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function findClosestPaletteColor(target: Rgb, palette: readonly string[]): string {
  let bestHex = palette[0];
  let bestDist = Infinity;
  for (const hex of palette) {
    const dist = rgbDist(target, hexToRgb(hex));
    if (dist < bestDist) {
      bestDist = dist;
      bestHex = hex;
    }
  }
  return bestHex;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 학생 ID(s1/s2/s3)별 개성 있는 기본 Parametric 3D Mii 파라미터를 반환한다.
 */
export function getDefaultAvatarTraits(
  studentId: StudentId,
): ParametricAvatarTraits {
  switch (studentId) {
    case 's1':
      return {
        skinColor: '#FFE0C2',
        hairColor: '#1E1B18',
        hairStyle: 'spiky',
        faceShape: 'round',
        eyeStyle: 'round',
        eyeScale: 1.02,
        eyeSpacing: 1.0,
        noseStyle: 'button',
        mouthStyle: 'grin',
        cheekBlush: true,
        hasGlasses: false,
        glassesColor: '#1E293B',
      };
    case 's2':
      return {
        skinColor: '#FFEBD8',
        hairColor: '#3B2820',
        hairStyle: 'bob',
        faceShape: 'oval',
        eyeStyle: 'sparkle',
        eyeScale: 1.08,
        eyeSpacing: 0.98,
        noseStyle: 'tiny',
        mouthStyle: 'smile',
        cheekBlush: true,
        hasGlasses: false,
        glassesColor: '#7C3AED',
      };
    case 's3':
      return {
        skinColor: '#F6CCA8',
        hairColor: '#6B4423',
        hairStyle: 'curly',
        faceShape: 'chubby',
        eyeStyle: 'happy',
        eyeScale: 1.04,
        eyeSpacing: 1.04,
        noseStyle: 'round',
        mouthStyle: 'cat',
        cheekBlush: true,
        hasGlasses: false,
        glassesColor: '#0F172A',
      };
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image API unavailable'));
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new Error('Invalid image dimensions'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = dataUrl;
  });
}

function getPixel(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
): { r: number; g: number; b: number; a: number } {
  const offset = (y * width + x) * 4;
  return {
    r: data[offset],
    g: data[offset + 1],
    b: data[offset + 2],
    a: data[offset + 3],
  };
}

function luminance(p: Rgb): number {
  return 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
}

/**
 * 96×96 오프스크린 Canvas 픽셀 분석으로 ParametricAvatarTraits를 추출한다.
 */
function analyzeImageData(imageData: ImageData): ParametricAvatarTraits {
  const { width, height, data } = imageData;

  // 0. 외곽 상단 모서리 대표 배경색 추정 (비-투명 사진용)
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  for (let y = 0; y < 6; y += 1) {
    for (let x = 0; x < 6; x += 1) {
      const p1 = getPixel(data, width, x, y);
      const p2 = getPixel(data, width, width - 1 - x, y);
      if (p1.a >= 32) {
        bgR += p1.r;
        bgG += p1.g;
        bgB += p1.b;
        bgCount += 1;
      }
      if (p2.a >= 32) {
        bgR += p2.r;
        bgG += p2.g;
        bgB += p2.b;
        bgCount += 1;
      }
    }
  }
  const borderBg: Rgb | null =
    bgCount > 0
      ? { r: bgR / bgCount, g: bgG / bgCount, b: bgB / bgCount }
      : null;

  // 1. 피부색: 중앙 얼굴 영역 (32~68% X, 36~68% Y)
  const skinX0 = Math.floor(width * 0.32);
  const skinX1 = Math.floor(width * 0.68);
  const skinY0 = Math.floor(height * 0.36);
  const skinY1 = Math.floor(height * 0.68);

  let skinSumR = 0;
  let skinSumG = 0;
  let skinSumB = 0;
  let skinCount = 0;
  let skinLumaSum = 0;

  for (let y = skinY0; y < skinY1; y += 1) {
    for (let x = skinX0; x < skinX1; x += 1) {
      const p = getPixel(data, width, x, y);
      if (p.a < 32) continue;
      const luma = luminance(p);
      // 아주 어두운 눈동자/속눈썹 픽셀은 피부 평균에서 제외
      if (luma < 55) continue;
      skinSumR += p.r;
      skinSumG += p.g;
      skinSumB += p.b;
      skinLumaSum += luma;
      skinCount += 1;
    }
  }

  const avgSkinRgb: Rgb =
    skinCount > 0
      ? {
          r: skinSumR / skinCount,
          g: skinSumG / skinCount,
          b: skinSumB / skinCount,
        }
      : hexToRgb('#FFE0C2');
  const skinColor = findClosestPaletteColor(avgSkinRgb, SKIN_PALETTE);
  const avgSkinLuma = skinCount > 0 ? skinLumaSum / skinCount : 190;

  // 2. 머리색: 상단 영역 (4~26% Y, 24~76% X)의 어두운/비-배경 픽셀 대표색
  const hairX0 = Math.floor(width * 0.24);
  const hairX1 = Math.floor(width * 0.76);
  const hairY0 = Math.floor(height * 0.04);
  const hairY1 = Math.floor(height * 0.26);

  let hairSumR = 0;
  let hairSumG = 0;
  let hairSumB = 0;
  let hairCount = 0;

  for (let y = hairY0; y < hairY1; y += 1) {
    for (let x = hairX0; x < hairX1; x += 1) {
      const p = getPixel(data, width, x, y);
      if (p.a < 32) continue;
      if (borderBg && rgbDist(p, borderBg) < 32) continue;
      const luma = luminance(p);
      // 피부보다 어둡거나 배경과 구분되는 픽셀을 머리카락 후보로 수집
      if (luma < avgSkinLuma - 18 || rgbDist(p, avgSkinRgb) > 45) {
        hairSumR += p.r;
        hairSumG += p.g;
        hairSumB += p.b;
        hairCount += 1;
      }
    }
  }

  const avgHairRgb: Rgb =
    hairCount > 0
      ? {
          r: hairSumR / hairCount,
          g: hairSumG / hairCount,
          b: hairSumB / hairCount,
        }
      : hexToRgb('#1E1B18');
  const hairColor = findClosestPaletteColor(avgHairRgb, HAIR_PALETTE);
  const hairTargetRgb = hexToRgb(hairColor);

  const isHairLike = (p: { r: number; g: number; b: number; a: number }) => {
    if (p.a < 32) return false;
    if (borderBg && rgbDist(p, borderBg) < 28) return false;
    return (
      rgbDist(p, avgHairRgb) < 62 || rgbDist(p, hairTargetRgb) < 58
    );
  };

  // 3. 헤어스타일 판정
  // 3-a) 좌우 옆머리 하단 밀도 (52~82% Y, 8~24% & 76~92% X)
  const sideY0 = Math.floor(height * 0.52);
  const sideY1 = Math.floor(height * 0.82);
  const leftX0 = Math.floor(width * 0.08);
  const leftX1 = Math.floor(width * 0.24);
  const rightX0 = Math.floor(width * 0.76);
  const rightX1 = Math.floor(width * 0.92);

  let leftHair = 0;
  let leftTotal = 0;
  let rightHair = 0;
  let rightTotal = 0;
  let outerLowHair = 0;
  let outerLowTotal = 0;

  for (let y = sideY0; y < sideY1; y += 1) {
    for (let x = leftX0; x < leftX1; x += 1) {
      leftTotal += 1;
      if (isHairLike(getPixel(data, width, x, y))) leftHair += 1;
    }
    for (let x = rightX0; x < rightX1; x += 1) {
      rightTotal += 1;
      if (isHairLike(getPixel(data, width, x, y))) rightHair += 1;
    }
    if (y >= Math.floor(height * 0.66)) {
      for (let x = Math.floor(width * 0.04); x < Math.floor(width * 0.14); x += 1) {
        outerLowTotal += 1;
        if (isHairLike(getPixel(data, width, x, y))) outerLowHair += 1;
      }
      for (let x = Math.floor(width * 0.86); x < Math.floor(width * 0.96); x += 1) {
        outerLowTotal += 1;
        if (isHairLike(getPixel(data, width, x, y))) outerLowHair += 1;
      }
    }
  }

  const leftDensity = leftTotal > 0 ? leftHair / leftTotal : 0;
  const rightDensity = rightTotal > 0 ? rightHair / rightTotal : 0;
  const sideDensity = (leftDensity + rightDensity) / 2;
  const outerLowDensity = outerLowTotal > 0 ? outerLowHair / outerLowTotal : 0;

  // 3-b) 이마 영역 앞머리 밀도 (24~36% Y, 30~70% X)
  const bangsY0 = Math.floor(height * 0.24);
  const bangsY1 = Math.floor(height * 0.36);
  const bangsX0 = Math.floor(width * 0.3);
  const bangsX1 = Math.floor(width * 0.7);
  let bangsHair = 0;
  let bangsTotal = 0;
  for (let y = bangsY0; y < bangsY1; y += 1) {
    for (let x = bangsX0; x < bangsX1; x += 1) {
      bangsTotal += 1;
      if (isHairLike(getPixel(data, width, x, y))) bangsHair += 1;
    }
  }
  const bangsDensity = bangsTotal > 0 ? bangsHair / bangsTotal : 0;

  // 3-c) 상단 볼륨/에지 대비 (4~22% Y, 20~80% X)
  let topEdgeSum = 0;
  let topEdgeCount = 0;
  for (let y = Math.floor(height * 0.04); y < Math.floor(height * 0.22); y += 1) {
    for (let x = Math.floor(width * 0.2); x < Math.floor(width * 0.8) - 1; x += 1) {
      const p1 = getPixel(data, width, x, y);
      const p2 = getPixel(data, width, x + 1, y);
      if (p1.a < 32 && p2.a < 32) continue;
      topEdgeSum += Math.abs(luminance(p1) - luminance(p2));
      topEdgeCount += 1;
    }
  }
  const topContrast = topEdgeCount > 0 ? topEdgeSum / topEdgeCount : 15;

  let hairStyle: AvatarHairStyle;
  if (sideDensity >= 0.34) {
    hairStyle =
      outerLowDensity >= 0.28 && Math.abs(leftDensity - rightDensity) < 0.18
        ? 'pigtails'
        : 'bob';
  } else if (bangsDensity >= 0.42) {
    hairStyle = 'bangs';
  } else if (topContrast >= 26) {
    hairStyle = 'spiky';
  } else if (topContrast >= 16) {
    hairStyle = 'curly';
  } else {
    hairStyle = 'short';
  }

  // 4. 얼굴형: 피부색과 유사한 영역의 가로/세로 바운딩 박스 비율
  let minSkinX = width;
  let maxSkinX = 0;
  let minSkinY = height;
  let maxSkinY = 0;
  let skinBoxPixels = 0;

  for (let y = Math.floor(height * 0.2); y < Math.floor(height * 0.85); y += 1) {
    for (let x = Math.floor(width * 0.15); x < Math.floor(width * 0.85); x += 1) {
      const p = getPixel(data, width, x, y);
      if (p.a < 32) continue;
      if (rgbDist(p, avgSkinRgb) <= 58) {
        if (x < minSkinX) minSkinX = x;
        if (x > maxSkinX) maxSkinX = x;
        if (y < minSkinY) minSkinY = y;
        if (y > maxSkinY) maxSkinY = y;
        skinBoxPixels += 1;
      }
    }
  }

  let faceShape: AvatarFaceShape = 'round';
  if (skinBoxPixels > 80 && maxSkinY > minSkinY) {
    const aspect = (maxSkinX - minSkinX) / (maxSkinY - minSkinY);
    if (aspect >= 0.96) {
      faceShape = 'chubby';
    } else if (aspect <= 0.78) {
      faceShape = 'oval';
    } else {
      faceShape = 'round';
    }
  }

  // 5. 안경 착용 여부 & 눈 크기/간격 (눈 영역: 24~76% X, 38~52% Y)
  const eyeX0 = Math.floor(width * 0.24);
  const eyeX1 = Math.floor(width * 0.76);
  const eyeY0 = Math.floor(height * 0.38);
  const eyeY1 = Math.floor(height * 0.52);
  const midX = Math.floor(width * 0.5);

  let edgeSum = 0;
  let eyePixels = 0;
  let darkFramePixels = 0;
  let frameR = 0;
  let frameG = 0;
  let frameB = 0;
  let leftEyeXSum = 0;
  let leftEyeWeight = 0;
  let rightEyeXSum = 0;
  let rightEyeWeight = 0;

  for (let y = eyeY0; y < eyeY1 - 1; y += 1) {
    for (let x = eyeX0; x < eyeX1 - 1; x += 1) {
      const p = getPixel(data, width, x, y);
      if (p.a < 32) continue;
      const pr = getPixel(data, width, x + 1, y);
      const pd = getPixel(data, width, x, y + 1);
      const luma = luminance(p);
      const gx = Math.abs(luma - luminance(pr));
      const gy = Math.abs(luma - luminance(pd));
      const grad = gx + gy;

      edgeSum += grad;
      eyePixels += 1;

      if (luma < avgSkinLuma - 55) {
        darkFramePixels += 1;
        frameR += p.r;
        frameG += p.g;
        frameB += p.b;

        const weight = avgSkinLuma - luma;
        if (x < midX) {
          leftEyeXSum += x * weight;
          leftEyeWeight += weight;
        } else {
          rightEyeXSum += x * weight;
          rightEyeWeight += weight;
        }
      }
    }
  }

  const avgEyeEdge = eyePixels > 0 ? edgeSum / eyePixels : 0;
  const darkDensity = eyePixels > 0 ? darkFramePixels / eyePixels : 0;

  // 안경테는 눈 주변에 뚜렷한 수평·수직 에지와 일정 이상의 어두운 프레임 밀도를 만든다.
  const hasGlasses = avgEyeEdge >= 32 && darkDensity >= 0.14;
  let glassesColor = '#1E293B';
  if (hasGlasses && darkFramePixels > 0) {
    const avgFrame: Rgb = {
      r: frameR / darkFramePixels,
      g: frameG / darkFramePixels,
      b: frameB / darkFramePixels,
    };
    glassesColor = findClosestPaletteColor(avgFrame, [
      '#1E293B',
      '#78350F',
      '#1D4ED8',
      '#7C3AED',
      '#BE123C',
    ]);
  }

  // 6. 눈 크기/간격 & 눈·코·입 스타일 추정
  const eyeScale = round2(
    clamp(0.92 + darkDensity * 1.15, 0.9, 1.15),
  );

  let eyeSpacing = 1.0;
  if (leftEyeWeight > 0 && rightEyeWeight > 0) {
    const leftCenter = leftEyeXSum / leftEyeWeight;
    const rightCenter = rightEyeXSum / rightEyeWeight;
    const normalizedGap = (rightCenter - leftCenter) / width; // 대략 0.22 ~ 0.34
    eyeSpacing = round2(
      clamp(0.92 + ((normalizedGap - 0.22) / 0.12) * 0.18, 0.92, 1.1),
    );
  }

  let eyeStyle: AvatarEyeStyle;
  if (avgEyeEdge >= 28) {
    eyeStyle = 'sparkle';
  } else if (darkDensity >= 0.13) {
    eyeStyle = 'wide';
  } else if (avgSkinLuma >= 185) {
    eyeStyle = 'happy';
  } else {
    eyeStyle = 'round';
  }

  const noseStyle: AvatarNoseStyle =
    faceShape === 'chubby'
      ? 'round'
      : faceShape === 'oval'
        ? 'tiny'
        : 'button';

  // 입 영역 (60~74% Y, 36~64% X) 밝기 대비로 입 모양 추정
  let mouthContrastSum = 0;
  let mouthPixels = 0;
  for (let y = Math.floor(height * 0.6); y < Math.floor(height * 0.74); y += 1) {
    for (let x = Math.floor(width * 0.36); x < Math.floor(width * 0.64); x += 1) {
      const p = getPixel(data, width, x, y);
      if (p.a < 32) continue;
      mouthContrastSum += Math.abs(luminance(p) - avgSkinLuma);
      mouthPixels += 1;
    }
  }
  const mouthContrast = mouthPixels > 0 ? mouthContrastSum / mouthPixels : 16;

  let mouthStyle: AvatarMouthStyle;
  if (mouthContrast >= 30) {
    mouthStyle = 'open';
  } else if (mouthContrast >= 20) {
    mouthStyle = 'grin';
  } else if (faceShape === 'chubby') {
    mouthStyle = 'cat';
  } else {
    mouthStyle = 'smile';
  }

  return {
    skinColor,
    hairColor,
    hairStyle,
    faceShape,
    eyeStyle,
    eyeScale,
    eyeSpacing,
    noseStyle,
    mouthStyle,
    cheekBlush: true,
    hasGlasses,
    glassesColor,
  };
}

/**
 * 로컬 브라우저 Canvas 기반 기본 분석기 구현체
 */
export const localCanvasAvatarAnalyzer: AvatarAnalyzerProvider = {
  async analyze(imageDataUrl: string): Promise<ParametricAvatarTraits> {
    if (
      !imageDataUrl ||
      typeof document === 'undefined' ||
      typeof Image === 'undefined'
    ) {
      return getDefaultAvatarTraits('s1');
    }

    try {
      const img = await loadImage(imageDataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = ANALYSIS_SIZE;
      canvas.height = ANALYSIS_SIZE;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return getDefaultAvatarTraits('s1');
      }

      // 중앙 정사각형 cover 크롭으로 96×96 샘플링
      const cropSize = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = Math.floor((img.naturalWidth - cropSize) / 2);
      const sy = Math.floor((img.naturalHeight - cropSize) / 2);

      ctx.clearRect(0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE);
      ctx.drawImage(
        img,
        sx,
        sy,
        cropSize,
        cropSize,
        0,
        0,
        ANALYSIS_SIZE,
        ANALYSIS_SIZE,
      );

      const imageData = ctx.getImageData(0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE);
      return analyzeImageData(imageData);
    } catch {
      return getDefaultAvatarTraits('s1');
    }
  },
};

/**
 * 사진 DataURL을 분석해 Parametric 3D Mii 아바타 파라미터를 자동 추출한다.
 * 이미지 로드 실패나 SSR 환경에서는 기본 Mii 파라미터를 안전하게 반환한다.
 */
export async function analyzePhotoToAvatarTraits(
  imageDataUrl: string,
): Promise<ParametricAvatarTraits> {
  return localCanvasAvatarAnalyzer.analyze(imageDataUrl);
}
