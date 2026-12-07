import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import { cropFaceImage } from '../data/imageUtils';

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
 * 원형 격자 + 확대/드래그 얼굴 크롭 모달
 * - 260x260 정사각형 영역 + SVG evenodd 원형 마스크 + 3x3 격자 + 중앙 십자선
 * - 마우스/터치 포인터 드래그 및 1.0x~3.5x 확대/축소 지원
 */
export function FaceCropModal({
  studentName,
  imageDataUrl,
  onCancel,
  onConfirm,
}: FaceCropModalProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null,
  );
  const [zoom, setZoom] = useState<number>(1.0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // 이미지 원본 크기 로드
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setNaturalSize({
          w: Math.max(1, img.naturalWidth),
          h: Math.max(1, img.naturalHeight),
        });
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

  const coverScale = naturalSize
    ? Math.max(VIEWPORT_SIZE / naturalSize.w, VIEWPORT_SIZE / naturalSize.h)
    : 1;
  const displayWidth = naturalSize ? naturalSize.w * coverScale * zoom : VIEWPORT_SIZE;
  const displayHeight = naturalSize ? naturalSize.h * coverScale * zoom : VIEWPORT_SIZE;

  const getClampedOffset = (x: number, y: number, targetZoom: number) => {
    if (!naturalSize) return { x: 0, y: 0 };
    const w = naturalSize.w * coverScale * targetZoom;
    const h = naturalSize.h * coverScale * targetZoom;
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
    setZoom(1.0);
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
      <div className="flex w-full max-w-md flex-col gap-4 rounded border border-[#18181B] bg-[var(--surface)] p-5">
        {/* 모달 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              FACE CROP
            </p>
            <h2
              id="face-crop-title"
              className="mt-0.5 text-lg font-extrabold tracking-tight text-[var(--text)]"
            >
              {studentName} 얼굴 위치 맞추기
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              사진을 드래그해 얼굴을 원 중앙에 맞추고 크기를 조절하세요.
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

        {/* 260x260 크롭 뷰포트 */}
        <div className="flex flex-col items-center gap-3">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative touch-none select-none overflow-hidden rounded border-2 border-[#18181B] bg-[#18181B] cursor-grab active:cursor-grabbing"
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
          >
            {/* 드래그/확대 대상 사진 */}
            <img
              src={imageDataUrl}
              alt={`${studentName} 크롭 미리보기`}
              draggable={false}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none select-none"
              style={{
                width: displayWidth,
                height: displayHeight,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
            />

            {/* 원형 마스크 + 선명한 원형 테두리 + 3x3 격자 + 중앙 십자선 SVG */}
            <svg
              width={VIEWPORT_SIZE}
              height={VIEWPORT_SIZE}
              viewBox="0 0 260 260"
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              <defs>
                <clipPath id="face-circle-clip">
                  <circle cx="130" cy="130" r="120" />
                </clipPath>
              </defs>

              {/* 바깥 어두운 원형 마스크 (evenodd 구멍) */}
              <path
                d="M0 0 H260 V260 H0 Z M130 10 A120 120 0 1 0 130 250 A120 120 0 1 0 130 10 Z"
                fill="rgba(24, 24, 27, 0.56)"
                fillRule="evenodd"
              />

              {/* 원형 내부 3x3 격자 */}
              <g
                clipPath="url(#face-circle-clip)"
                stroke="#FFFFFF"
                strokeWidth="1"
                opacity="0.65"
              >
                <line x1="90" y1="10" x2="90" y2="250" />
                <line x1="170" y1="10" x2="170" y2="250" />
                <line x1="10" y1="90" x2="250" y2="90" />
                <line x1="10" y1="170" x2="250" y2="170" />
              </g>

              {/* 중앙 십자선 */}
              <g stroke="#D94826" strokeWidth="1.6" opacity="0.9">
                <line x1="118" y1="130" x2="142" y2="130" />
                <line x1="130" y1="118" x2="130" y2="142" />
              </g>

              {/* 선명한 원형 테두리 */}
              <circle
                cx="130"
                cy="130"
                r="120"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.4"
              />
            </svg>
          </div>

          {/* 확대/축소 컨트롤 */}
          <div className="w-full space-y-2 rounded border border-[var(--border)] bg-[var(--bg)] p-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[var(--muted)]">확대 / 축소</span>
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
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:opacity-40"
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
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex justify-end">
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
          </div>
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
            disabled={saving || !naturalSize}
            className="min-h-[46px] flex-1 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent-text)] hover:opacity-95 disabled:opacity-50"
          >
            {saving ? '저장 중...' : '이대로 저장'}
          </button>
        </div>
      </div>
    </div>
  );
}
