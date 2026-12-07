/**
 * 이미지 압축 및 리사이즈 유틸리티
 * - 학생 얼굴 사진과 문제 첨부 이미지를 브라우저 Canvas API로 압축하여
 *   외부 서버 전송 없이 로컬 Data URL(JPEG)로 변환한다.
 */

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB
const FACE_IMAGE_SIZE = 180;
const FACE_IMAGE_QUALITY = 0.76;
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
 * 캔버스 2D 컨텍스트를 생성하고 흰색 배경을 채운다(투명 PNG의 JPEG 변환 시 검은 배경 방지).
 */
function createWhiteCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  if (typeof document === 'undefined') {
    throw new Error('브라우저 환경에서만 이미지를 압축할 수 있습니다.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('이미지 처리를 위한 캔버스를 초기화할 수 없습니다.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  return { canvas, ctx };
}

/**
 * 학생 얼굴 사진을 정사각형 중앙 크롭(180x180, JPEG 0.76)하여 Data URL로 반환한다.
 */
export async function compressFaceImage(file: File): Promise<string> {
  validateImageFile(file);
  const img = await loadImageFromFile(file);

  const cropSize = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = Math.floor((img.naturalWidth - cropSize) / 2);
  const sy = Math.floor((img.naturalHeight - cropSize) / 2);

  const { canvas, ctx } = createWhiteCanvas(FACE_IMAGE_SIZE, FACE_IMAGE_SIZE);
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
    FACE_IMAGE_SIZE,
    FACE_IMAGE_SIZE,
  );

  return canvas.toDataURL('image/jpeg', FACE_IMAGE_QUALITY);
}

/**
 * 원형 크롭 모달의 뷰포트 상태(cover 스케일 × zoom, offsetX/offsetY) 그대로
 * 180x180 JPEG(0.76) Data URL로 크롭·압축하여 반환한다.
 */
export async function cropFaceImage(params: FaceCropParams): Promise<string> {
  const { imageDataUrl, offsetX, offsetY, zoom, viewportSize } = params;

  if (!imageDataUrl) {
    throw new Error('크롭할 이미지 데이터가 비어 있습니다.');
  }

  const safeViewport = viewportSize > 0 ? viewportSize : FACE_IMAGE_SIZE;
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

  const outputRatio = FACE_IMAGE_SIZE / safeViewport;

  const { canvas, ctx } = createWhiteCanvas(FACE_IMAGE_SIZE, FACE_IMAGE_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    drawX * outputRatio,
    drawY * outputRatio,
    drawWidth * outputRatio,
    drawHeight * outputRatio,
  );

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
