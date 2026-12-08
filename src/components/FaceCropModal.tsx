import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw, Scissors, X } from 'lucide-react';
import { applySmartCutout, cropFaceImage } from '../data/imageUtils';

interface FaceCropModalProps {
  studentName: string;
  imageDataUrl: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const VIEWPORT_SIZE = 260;
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 3.5;
const ZOOM_STEP = 0.05;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 대두(SD) 캐릭터 얼굴 맞추기 크롭 모달
 * - 기본은 원본 얼굴 선명 유지(removeBackground = false)
 * - 부드러운 계란형 얼굴 가이드 + 하단 미리보기 옷 몸통 실루엣을 함께 보여줘
 *   얼굴을 크게 확대해 맞추면 바로 귀여운 SD 캐릭터 완성!
 * - 필요 시 보조 옵션으로 배경 자동 지우기(누끼) 켜기 가능
 */
export function FaceCropModal({
  studentName,
  imageDataUrl,
  onCancel,
  onConfirm,
}: FaceCropModalProps) {
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1.15);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [removeBackground, setRemoveBackground] = useState<boolean>(false);
  const [bgTolerance, setBgTolerance] = useState<number>(30);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // 이미지 로드
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedImg(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setError('사진을 불러오지 못했습니다. 다른 이미지로 다시 시도해 주세요.');
      }
    };
    img.src = imageDataUrl;
    return () => {
      cancelled = true;
    };
  }, [imageDataUrl]);

  // ESC 키로 모달 닫기
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel, saving]);

  const coverScale = loadedImg
    ? Math.max(
        VIEWPORT_SIZE / Math.max(1, loadedImg.naturalWidth),
        VIEWPORT_SIZE / Math.max(1, loadedImg.naturalHeight),
      )
    : 1;

  // 캔버스 실시간 렌더링
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !loadedImg) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.clearRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
    if (!removeBackground) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
    }

    const drawWidth = loadedImg.naturalWidth * coverScale * zoom;
    const drawHeight = loadedImg.naturalHeight * coverScale * zoom;
    const drawX = VIEWPORT_SIZE / 2 + offset.x - drawWidth / 2;
    const drawY = VIEWPORT_SIZE / 2 + offset.y - drawHeight / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loadedImg, drawX, drawY, drawWidth, drawHeight);

    if (removeBackground && bgTolerance > 0) {
      const raw = ctx.getImageData(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
      const cutout = applySmartCutout(raw, bgTolerance);
      ctx.putImageData(cutout, 0, 0);
    }
  }, [loadedImg, coverScale, zoom, offset, removeBackground, bgTolerance]);

  const getClampedOffset = (x: number, y: number, targetZoom: number) => {
    if (!loadedImg) return { x: 0, y: 0 };
    const w = loadedImg.naturalWidth * coverScale * targetZoom;
    const h = loadedImg.naturalHeight * coverScale * targetZoom;
    const maxX = Math.max(0, (w - VIEWPORT_SIZE) / 2);
    const maxY = Math.max(0, (h - VIEWPORT_SIZE) / 2);
    return {
      x: clamp(x, -maxX, maxX),
      y: clamp(y, -maxY, maxY),
    };
  };

  const handleZoomChange = (nextZoomRaw: number) => {
    const nextZoom = Number(clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM).toFixed(2));
    setZoom(nextZoom);
    setOffset((prev) => getClampedOffset(prev.x, prev.y, nextZoom));
  };

  const handleReset = () => {
    setZoom(1.15);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (saving) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(getClampedOffset(drag.originX + dx, drag.originY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const cropped = await cropFaceImage({
        imageDataUrl,
        offsetX: offset.x,
        offsetY: offset.y,
        zoom,
        viewportSize: VIEWPORT_SIZE,
        removeBackground,
        bgTolerance,
        eraseMaskDataUrl: null,
      });
      onConfirm(cropped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : '얼굴 사진을 저장하지 못했습니다.',
      );
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="face-crop-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col gap-3.5 overflow-y-auto rounded border border-[#18181B] bg-[var(--surface)] p-5">
        {/* 모달 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              CHARACTER FACE FIT
            </p>
            <h2
              id="face-crop-title"
              className="mt-0.5 text-lg font-extrabold tracking-tight text-[var(--text)]"
            >
              {studentName} 얼굴 크게 맞추기
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              눈·코·입을 중앙 가이드에 맞추면 3D 두상에 입체적으로 자동 조각됩니다
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label="닫기"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 260x260 얼굴 크롭 뷰포트 + 하단 미리보기 옷 몸통 실루엣 */}
        <div className="flex flex-col items-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`${
              removeBackground ? 'checkerboard-bg' : 'bg-[#18181B]'
            } relative z-10 touch-none select-none overflow-hidden rounded border-2 border-[#18181B] cursor-grab active:cursor-grabbing`}
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
          >
            <canvas
              ref={previewCanvasRef}
              width={VIEWPORT_SIZE}
              height={VIEWPORT_SIZE}
              className="pointer-events-none block h-full w-full"
            />

            {/* 계란형 얼굴 가이드 마스크 + 3x3 격자 + 중앙 십자선 */}
            <svg
              width={VIEWPORT_SIZE}
              height={VIEWPORT_SIZE}
              viewBox="0 0 260 260"
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              <defs>
                <clipPath id="egg-face-clip">
                  <ellipse cx="130" cy="130" rx="112" ry="120" />
                </clipPath>
              </defs>

              {/* 바깥 어두운 계란형 마스크 */}
              <path
                d="M0 0 H260 V260 H0 Z M130 10 A112 120 0 1 0 130 250 A112 120 0 1 0 130 10 Z"
                fill="rgba(24, 24, 27, 0.56)"
                fillRule="evenodd"
              />

              {/* 내부 연한 격자 */}
              <g clipPath="url(#egg-face-clip)" stroke="#FFFFFF" strokeWidth="1" opacity="0.5">
                <line x1="92" y1="10" x2="92" y2="250" />
                <line x1="168" y1="10" x2="168" y2="250" />
                <line x1="18" y1="94" x2="242" y2="94" />
                <line x1="18" y1="168" x2="242" y2="168" />
              </g>

              {/* 눈 높이 가로선 + 코 중앙 세로선 (3D 조각 정합 가이드) */}
              <g clipPath="url(#egg-face-clip)" stroke="#FACC15" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.78">
                <line x1="22" y1="114" x2="238" y2="114" />
                <line x1="130" y1="16" x2="130" y2="244" />
              </g>

              {/* 중앙 십자선 */}
              <g stroke="#D94826" strokeWidth="1.6" opacity="0.9">
                <line x1="118" y1="130" x2="142" y2="130" />
                <line x1="130" y1="118" x2="130" y2="142" />
              </g>

              {/* 선명한 계란형 얼굴 테두리 */}
              <ellipse
                cx="130"
                cy="130"
                rx="112"
                ry="120"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.6"
              />
            </svg>
          </div>

          {/* 하단 미리보기 귀여운 옷 몸통 실루엣 (캐릭터 완성 느낌 직관 제시) */}
          <svg
            width="138"
            height="58"
            viewBox="0 0 100 50"
            className="pointer-events-none -mt-3 opacity-90"
            aria-hidden="true"
          >
            <path d="M27 8 C14 10 7 18 10 25 C13 30 22 26 28 20 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M73 8 C86 10 93 18 90 25 C87 30 78 26 72 20 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M27 5 C27 2 73 2 73 5 L77 32 C77 36 73 38 68 38 H32 C27 38 23 36 23 32 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M40 7 Q50 15 60 7" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </div>

        {/* 확대/축소 + 보조 누끼 토글 */}
        <div className="w-full space-y-2.5 rounded border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-[var(--muted)]">얼굴 확대 / 축소</span>
            <span className="tabular-nums text-[var(--accent)]">
              {zoom.toFixed(2)}x
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              disabled={zoom <= MIN_ZOOM || saving}
              aria-label="축소"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={ZOOM_STEP}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="사진 확대 배율"
              className="h-2 flex-1 cursor-pointer accent-[var(--accent)]"
            />

            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              disabled={zoom >= MAX_ZOOM || saving}
              aria-label="확대"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* 보조 옵션: 배경 자동 지우기 */}
          <div className="flex items-center justify-between border-t border-[var(--border)] pt-2">
            <button
              type="button"
              onClick={() => setRemoveBackground((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-bold transition-colors ${
                removeBackground
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>배경 지우기(선택): {removeBackground ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>위치 초기화</span>
            </button>
          </div>

          {removeBackground && (
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[var(--muted)]">배경 지우기 강도</span>
                <span className="tabular-nums text-[var(--accent)]">
                  {bgTolerance}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={1}
                value={bgTolerance}
                onChange={(e) => setBgTolerance(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-[var(--accent)]"
              />
            </div>
          )}
        </div>

        {error && (
          <p className="rounded border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-bold text-[var(--accent)]">
            {error}
          </p>
        )}

        {/* 하단 버튼 */}
        <div className="flex gap-2 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="min-h-[46px] flex-1 rounded border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={saving || !loadedImg}
            className="min-h-[46px] flex-1 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent-text)] hover:opacity-95 disabled:opacity-50"
          >
            {saving ? '저장 중...' : '이대로 저장'}
          </button>
        </div>
      </div>
    </div>
  );
}
