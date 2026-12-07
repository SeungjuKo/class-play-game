/**
 * 이미지 압축, 리사이즈 및 스마트 누끼(배경 제거) 유틸리티
 * - 초상권 보호를 위해 외부 서버 전송 없이 브라우저 Canvas API로만 처리한다.
 * - 학생 얼굴 사진은 스마트 누끼(BFS Flood-Fill + 알파 페더링)로 배경을 제거한
 *   투명 PNG(220x220) 또는 경량 JPEG로 변환한다.
 */

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB
const FACE_OUTPUT_SIZE = 220;
const FACE_IMAGE_QUALITY = 0.76;
const DEFAULT_BG_TOLERANCE = 34;
const FEATHER_TOLERANCE_BAND = 18;
const TOLERANCE_TO_RGB_SCALE = 2.2;
const QUESTION_MAX_WIDTH = 640;
const QUESTION_IMAGE_QUALITY = 0.8;

export interface FaceCropParams {
  imageDataUrl: string;
  /** 뷰포트(정사각형) 기준 이미지 중심에서의 X 이동량 (px) */
  offsetX: number;
  /** 뷰포트(정사각형) 기준 이미지 중심에서의 Y 이동량 (px) */
  offsetY: number;
  /** 기본 cover 스케일 대비 추가 확대 배율 (1 ~ 3.5) */
  zoom: number;
  /** 모달의 원형 크롭 뷰포트 크기 (px, 예: 260) */
  viewportSize: number;
  /** 스마트 누끼(배경 제거) 적용 여부 (기본 true) */
  removeBackground?: boolean;
  /** 배경 제거 민감도 (0~100, 기본 34) */
  bgTolerance?: number;
  /** 지우개 브러시로 추가 수정한 마스크 캔버스 DataURL (불투명 영역을 투명화) */
  eraseMaskDataUrl?: string | null;
}

/**
 * 업로드 파일의 MIME 타입과 크기를 검증한다.
 */
function validateImageFile(file: File): void {
  if (!file) {
    throw new Error('업로드할 이미지 파일이 선택되지 않았습니다.');
  }

  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('이미지 파일(JPG, PNG, WebP 등)만 업로드할 수 있습니다.');
  }

  if (file.size <= 0) {
    throw new Error('비어 있는 파일은 업로드할 수 없습니다.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('이미지 파일 크기는 15MB 이하만 업로드할 수 있습니다.');
  }
}

/**
 * 업로드된 이미지 파일을 검증(MIME, 크기)한 뒤 Data URL 문자열로 읽는다.
 */
export function readImageFileAsDataUrl(file: File): Promise<string> {
  try {
    validateImageFile(file);
  } catch (error) {
    return Promise.reject(error);
  }

  if (typeof FileReader === 'undefined') {
    return Promise.reject(
      new Error('브라우저 환경에서만 이미지를 읽을 수 있습니다.'),
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('이미지 파일을 읽는 중 오류가 발생했습니다.'));
    };

    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('이미지 데이터를 불러올 수 없습니다.'));
        return;
      }
      resolve(result);
    };

    reader.readAsDataURL(file);
  });
}

/**
 * Data URL 문자열을 HTMLImageElement로 비동기 로드한다.
 */
function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  if (typeof Image === 'undefined') {
    return Promise.reject(
      new Error('브라우저 환경에서만 이미지를 처리할 수 있습니다.'),
    );
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new Error('올바른 이미지 크기를 확인할 수 없습니다.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      reject(new Error('손상되었거나 지원하지 않는 이미지 파일입니다.'));
    };
    img.src = dataUrl;
  });
}

/**
 * File 객체를 HTMLImageElement로 비동기 로드한다.
 */
async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const dataUrl = await readImageFileAsDataUrl(file);
  return loadImageFromDataUrl(dataUrl);
}

/**
 * 투명 배경 캔버스 2D 컨텍스트를 생성한다.
 */
function createTransparentCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  if (typeof document === 'undefined') {
    throw new Error('브라우저 환경에서만 이미지를 처리할 수 있습니다.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('이미지 처리를 위한 캔버스를 초기화할 수 없습니다.');
  }

  return { canvas, ctx };
}

/**
 * 캔버스 2D 컨텍스트를 생성하고 흰색 배경을 채운다(투명 PNG의 JPEG 변환 시 검은 배경 방지).
 */
function createWhiteCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const { canvas, ctx } = createTransparentCanvas(width, height);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

/**
 * RGB 두 색상 간 유클리드 거리를 계산한다.
 */
function rgbDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * 상단·좌우 상단 테두리 픽셀들의 중앙값으로 대표 배경색을 추정한다.
 * (하단 중앙의 학생 옷/어깨가 배경색 추정에 섞이는 것을 방지한다.)
 */
function estimateBorderBackgroundRgb(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  const pushPixel = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    if (data[offset + 3] < 16) return;
    rs.push(data[offset]);
    gs.push(data[offset + 1]);
    bs.push(data[offset + 2]);
  };

  for (let x = 0; x < width; x += 1) {
    pushPixel(x, 0);
  }
  const sideLimitY = Math.max(1, Math.floor(height * 0.7));
  for (let y = 1; y < sideLimitY; y += 1) {
    pushPixel(0, y);
    pushPixel(width - 1, y);
  }

  if (rs.length === 0) {
    return [255, 255, 255];
  }

  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);

  return [rs[mid], gs[mid], bs[mid]];
}

function cloneImageData(
  source: ImageData,
  nextData: Uint8ClampedArray,
): ImageData {
  if (typeof ImageData !== 'undefined') {
    return new ImageData(
      new Uint8ClampedArray(nextData),
      source.width,
      source.height,
    );
  }
  return {
    data: nextData,
    width: source.width,
    height: source.height,
    colorSpace: source.colorSpace,
  } as ImageData;
}

/**
 * 스마트 누끼(배경 제거):
 * 이미지 외곽 테두리(상·하·좌·우)를 시작점으로 BFS Flood-Fill을 수행해
 * 외부와 연결된 배경 영역만 투명화(알파=0)하고, 경계 부근(tolerance ~ tolerance + 18)에
 * 부드러운 알파 페더링을 적용한다.
 * - 얼굴 내부의 피부/눈/옷은 외부와 연결되지 않으므로 보호된다.
 * - tolerance <= 0이면 원본을 그대로 반환한다.
 */
export function applySmartCutout(
  imageData: ImageData,
  tolerance: number,
): ImageData {
  const { width, height, data } = imageData;
  if (width <= 0 || height <= 0 || !Number.isFinite(tolerance) || tolerance <= 0) {
    return imageData;
  }

  const clampedTolerance = Math.min(100, Math.max(0, tolerance));
  const threshold = clampedTolerance * TOLERANCE_TO_RGB_SCALE;
  const featherWidth = FEATHER_TOLERANCE_BAND * TOLERANCE_TO_RGB_SCALE;
  const outerThreshold = threshold + featherWidth;

  const outData = new Uint8ClampedArray(data);
  const totalPixels = width * height;

  // 0: 전경(미방문), 1: 경계 페더링 픽셀, 2: 완전 배경(확정)
  const state = new Uint8Array(totalPixels);
  const seedPixel = new Int32Array(totalPixels);
  seedPixel.fill(-1);

  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const [bgR, bgG, bgB] = estimateBorderBackgroundRgb(data, width, height);

  const trySeedBorder = (x: number, y: number, strictToBg: boolean) => {
    const idx = y * width + x;
    if (state[idx] === 2) return;

    const offset = idx * 4;
    const alpha = data[offset + 3];
    if (alpha === 0) {
      state[idx] = 2;
      seedPixel[idx] = idx;
      queue[tail++] = idx;
      return;
    }

    const distToRepresentative = rgbDistance(
      data[offset],
      data[offset + 1],
      data[offset + 2],
      bgR,
      bgG,
      bgB,
    );

    // 상·좌·우 테두리는 넓은 허용치로 시드, 하단 중앙부는 대표 배경색과 가까운 픽셀만 시드해 옷을 보호한다.
    const seedLimit = strictToBg ? threshold : outerThreshold * 1.15;
    if (distToRepresentative <= seedLimit) {
      state[idx] = 2;
      seedPixel[idx] = idx;
      outData[offset + 3] = 0;
      queue[tail++] = idx;
    }
  };

  // 상단 테두리
  for (let x = 0; x < width; x += 1) {
    trySeedBorder(x, 0, false);
  }
  // 좌·우 테두리
  for (let y = 1; y < height - 1; y += 1) {
    trySeedBorder(0, y, false);
    trySeedBorder(width - 1, y, false);
  }
  // 하단 테두리 (중앙 60%는 학생 옷 보호를 위해 대표 배경색과 가까울 때만 시드)
  const bottomCenterStart = Math.floor(width * 0.2);
  const bottomCenterEnd = Math.ceil(width * 0.8);
  for (let x = 0; x < width; x += 1) {
    const isBottomCenter = x >= bottomCenterStart && x <= bottomCenterEnd;
    trySeedBorder(x, height - 1, isBottomCenter);
  }

  // BFS Flood-Fill (4방향 탐색)
  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (head < tail) {
    const currIdx = queue[head++];
    const cx = currIdx % width;
    const cy = (currIdx - cx) / width;

    const sIdx = seedPixel[currIdx];
    const sOffset = sIdx * 4;
    const sAlpha = data[sOffset + 3];
    const sr = sAlpha > 0 ? data[sOffset] : bgR;
    const sg = sAlpha > 0 ? data[sOffset + 1] : bgG;
    const sb = sAlpha > 0 ? data[sOffset + 2] : bgB;

    for (let dir = 0; dir < 4; dir += 1) {
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;

      const nextIdx = ny * width + nx;
      if (state[nextIdx] === 2) continue;

      const nOffset = nextIdx * 4;
      const nAlpha = data[nOffset + 3];
      if (nAlpha === 0) {
        state[nextIdx] = 2;
        seedPixel[nextIdx] = sIdx;
        queue[tail++] = nextIdx;
        continue;
      }

      const nr = data[nOffset];
      const ng = data[nOffset + 1];
      const nb = data[nOffset + 2];

      // 테두리 시드색과 대표 배경색 중 더 가까운 거리를 사용해 조명 그라데이션에 강하게 대응
      const distSeed = rgbDistance(nr, ng, nb, sr, sg, sb);
      const distRep = rgbDistance(nr, ng, nb, bgR, bgG, bgB);
      const dist = distSeed < distRep ? distSeed : distRep;

      if (dist <= threshold) {
        state[nextIdx] = 2;
        seedPixel[nextIdx] = sIdx;
        outData[nOffset + 3] = 0;
        queue[tail++] = nextIdx;
      } else if (dist <= outerThreshold) {
        const featherRatio = (dist - threshold) / featherWidth;
        const featheredAlpha = Math.round(nAlpha * featherRatio);
        if (state[nextIdx] === 0 || featheredAlpha < outData[nOffset + 3]) {
          outData[nOffset + 3] = featheredAlpha;
        }
        state[nextIdx] = 1;
      }
    }
  }

  // 완전 배경과 맞닿은 전경 1px 경계에 미세 안티앨리어싱을 적용해 거친 계단을 줄인다.
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * width + x;
      if (state[idx] !== 0) continue;

      let bgNeighbors = 0;
      if (state[idx - 1] === 2) bgNeighbors += 1;
      if (state[idx + 1] === 2) bgNeighbors += 1;
      if (state[idx - width] === 2) bgNeighbors += 1;
      if (state[idx + width] === 2) bgNeighbors += 1;

      if (bgNeighbors > 0) {
        const offset = idx * 4;
        const factor = bgNeighbors >= 3 ? 0.55 : bgNeighbors === 2 ? 0.75 : 0.9;
        outData[offset + 3] = Math.round(outData[offset + 3] * factor);
      }
    }
  }

  return cloneImageData(imageData, outData);
}

/**
 * 학생 얼굴 사진을 정사각형 중앙 크롭(220x220, JPEG 0.76)하여 Data URL로 반환한다.
 */
export async function compressFaceImage(file: File): Promise<string> {
  validateImageFile(file);
  const img = await loadImageFromFile(file);

  const cropSize = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = Math.floor((img.naturalWidth - cropSize) / 2);
  const sy = Math.floor((img.naturalHeight - cropSize) / 2);

  const { canvas, ctx } = createWhiteCanvas(FACE_OUTPUT_SIZE, FACE_OUTPUT_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    sx,
    sy,
    cropSize,
    cropSize,
    0,
    0,
    FACE_OUTPUT_SIZE,
    FACE_OUTPUT_SIZE,
  );

  return canvas.toDataURL('image/jpeg', FACE_IMAGE_QUALITY);
}

/**
 * 크롭 모달의 뷰포트 상태(cover 스케일 × zoom, offsetX/offsetY) 그대로
 * 220x220 출력 캔버스에 그려 반환한다.
 * - removeBackground !== false(기본): 스마트 누끼 + (선택) 지우개 마스크 합성 후 투명 PNG 반환.
 * - removeBackground === false: 흰 배경 JPEG(0.76) 반환.
 */
export async function cropFaceImage(params: FaceCropParams): Promise<string> {
  const {
    imageDataUrl,
    offsetX,
    offsetY,
    zoom,
    viewportSize,
    removeBackground = true,
    bgTolerance = DEFAULT_BG_TOLERANCE,
    eraseMaskDataUrl = null,
  } = params;

  if (!imageDataUrl) {
    throw new Error('크롭할 이미지 데이터가 비어 있습니다.');
  }

  const safeViewport = viewportSize > 0 ? viewportSize : FACE_OUTPUT_SIZE;
  const safeZoom = Number.isFinite(zoom)
    ? Math.min(3.5, Math.max(1, zoom))
    : 1;
  const safeOffsetX = Number.isFinite(offsetX) ? offsetX : 0;
  const safeOffsetY = Number.isFinite(offsetY) ? offsetY : 0;

  const img = await loadImageFromDataUrl(imageDataUrl);
  const baseScale = Math.max(
    safeViewport / img.naturalWidth,
    safeViewport / img.naturalHeight,
  );
  const displayScale = baseScale * safeZoom;

  const drawWidth = img.naturalWidth * displayScale;
  const drawHeight = img.naturalHeight * displayScale;
  const drawX = safeViewport / 2 + safeOffsetX - drawWidth / 2;
  const drawY = safeViewport / 2 + safeOffsetY - drawHeight / 2;

  const outputRatio = FACE_OUTPUT_SIZE / safeViewport;

  const { canvas, ctx } = removeBackground
    ? createTransparentCanvas(FACE_OUTPUT_SIZE, FACE_OUTPUT_SIZE)
    : createWhiteCanvas(FACE_OUTPUT_SIZE, FACE_OUTPUT_SIZE);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    drawX * outputRatio,
    drawY * outputRatio,
    drawWidth * outputRatio,
    drawHeight * outputRatio,
  );

  if (removeBackground) {
    if (bgTolerance > 0) {
      const rawImageData = ctx.getImageData(
        0,
        0,
        FACE_OUTPUT_SIZE,
        FACE_OUTPUT_SIZE,
      );
      const cutout = applySmartCutout(rawImageData, bgTolerance);
      ctx.putImageData(cutout, 0, 0);
    }

    if (eraseMaskDataUrl) {
      try {
        const maskImg = await loadImageFromDataUrl(eraseMaskDataUrl);
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(maskImg, 0, 0, FACE_OUTPUT_SIZE, FACE_OUTPUT_SIZE);
        ctx.restore();
      } catch {
        // 마스크 로드 실패 시 누끼 결과만 안전하게 유지
      }
    }

    return canvas.toDataURL('image/png');
  }

  return canvas.toDataURL('image/jpeg', FACE_IMAGE_QUALITY);
}

/**
 * 문제 첨부 이미지를 최대 가로 640px(비율 유지, JPEG 0.8)로 리사이즈하여 Data URL로 반환한다.
 */
export async function compressQuestionImage(file: File): Promise<string> {
  validateImageFile(file);
  const img = await loadImageFromFile(file);

  const scale =
    img.naturalWidth > QUESTION_MAX_WIDTH
      ? QUESTION_MAX_WIDTH / img.naturalWidth
      : 1;

  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const { canvas, ctx } = createWhiteCanvas(targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  return canvas.toDataURL('image/jpeg', QUESTION_IMAGE_QUALITY);
}
