import { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Scissors,
  X,
} from 'lucide-react';
import { applySmartCutout, cropFaceImage } from '../data/imageUtils';

interface FaceCropModalProps {
  studentName: string;
  imageDataUrl: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

type EditMode = 'position' | 'erase';

const VIEWPORT_SIZE = 260;
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 3.5;
const ZOOM_STEP = 0.05;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 실시간 누끼(배경 자동 제거) + 위치·확대 + 지우개 브러시 얼굴 편집 모달
 * - 투명 체크무늬 배경 위에서 applySmartCutout 결과를 실시간 미리보기
 * - 저장 시 투명 PNG Data URL 반환
 */
export function FaceCropModal({
  studentName,
  imageDataUrl,
  onCancel,
  onConfirm,
}: FaceCropModalProps) {
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [removeBackground, setRemoveBackground] = useState<boolean>(true);
  const [bgTolerance, setBgTolerance] = useState<number>(34);
  const [mode, setMode] = useState<EditMode>('position');
  const [maskVersion, setMaskVersion] = useState<number>(0);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasEraseStrokesRef = useRef<boolean>(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const eraseDragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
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

  // 오프스크린 지우개 마스크 캔버스 초기화
  useEffect(() => {
    const mask = document.createElement('canvas');
    mask.width = VIEWPORT_SIZE;
    mask.height = VIEWPORT_SIZE;
    maskCanvasRef.current = mask;
    hasEraseStrokesRef.current = false;
    setMaskVersion((v) => v + 1);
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

  // 실시간 누끼 + 지우개 마스크 미리보기 캔버스 렌더링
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

    if (removeBackground) {
      if (bgTolerance > 0) {
        const raw = ctx.getImageData(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
        const cutout = applySmartCutout(raw, bgTolerance);
        ctx.putImageData(cutout, 0, 0);
      }

      if (hasEraseStrokesRef.current && maskCanvasRef.current) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(maskCanvasRef.current, 0, 0);
        ctx.restore();
      }
    }
  }, [loadedImg, coverScale, zoom, offset, removeBackground, bgTolerance, maskVersion]);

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

  const handleResetPosition = () => {
    setZoom(1.0);
    setOffset({ x: 0, y: 0 });
  };

  const handleResetEraser = () => {
    const mask = maskCanvasRef.current;
    if (mask) {
      const ctx = mask.getContext('2d');
      ctx?.clearRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
    }
    hasEraseStrokesRef.current = false;
    setMaskVersion((v) => v + 1);
  };

  const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * VIEWPORT_SIZE,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * VIEWPORT_SIZE,
    };
  };

  const paintEraseMask = (x1: number, y1: number, x2: number, y2: number) => {
    const mask = maskCanvasRef.current;
    if (!mask) return;
    const ctx = mask.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    hasEraseStrokesRef.current = true;
    setMaskVersion((v) => v + 1);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (saving) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (mode === 'erase' && removeBackground) {
      const pt = getLocalCoords(e);
      eraseDragRef.current = { pointerId: e.pointerId, lastX: pt.x, lastY: pt.y };
      paintEraseMask(pt.x, pt.y, pt.x + 0.1, pt.y + 0.1);
      return;
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (eraseDragRef.current?.pointerId === e.pointerId) {
      const pt = getLocalCoords(e);
      paintEraseMask(
        eraseDragRef.current.lastX,
        eraseDragRef.current.lastY,
        pt.x,
        pt.y,
      );
      eraseDragRef.current.lastX = pt.x;
      eraseDragRef.current.lastY = pt.y;
      return;
    }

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
    if (eraseDragRef.current?.pointerId === e.pointerId) {
      eraseDragRef.current = null;
    }
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const eraseMaskDataUrl =
        removeBackground && hasEraseStrokesRef.current && maskCanvasRef.current
          ? maskCanvasRef.current.toDataURL('image/png')
          : null;

      const cropped = await cropFaceImage({
        imageDataUrl,
        offsetX: offset.x,
        offsetY: offset.y,
        zoom,
        viewportSize: VIEWPORT_SIZE,
        removeBackground,
        bgTolerance,
        eraseMaskDataUrl,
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
              SMART CUTOUT
            </p>
            <h2
              id="face-crop-title"
              className="mt-0.5 text-lg font-extrabold tracking-tight text-[var(--text)]"
            >
              {studentName} 얼굴 누끼 · 위치 맞추기
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              배경을 투명하게 지워 아이 얼굴 스티커로 크게 띄워 드려요.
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

        {/* 편집 모드 전환 (위치·확대 vs 지우개 브러시) */}
        <div className="grid grid-cols-2 gap-1.5 rounded border border-[var(--border)] bg-[var(--bg)] p-1">
          <button
            type="button"
            onClick={() => setMode('position')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded text-xs font-extrabold transition-colors ${
              mode === 'position'
                ? 'bg-[#18181B] text-white'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            <span>위치 · 확대</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRemoveBackground(true);
              setMode('erase');
            }}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded text-xs font-extrabold transition-colors ${
              mode === 'erase'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>지우개 브러시</span>
          </button>
        </div>

        {/* 260x260 투명 체크무늬 누끼 미리보기 뷰포트 */}
        <div className="flex flex-col items-center gap-3">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`checkerboard-bg relative touch-none select-none overflow-hidden rounded border-2 border-[#18181B] ${
              mode === 'erase'
                ? 'cursor-crosshair'
                : 'cursor-grab active:cursor-grabbing'
            }`}
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
          >
            <canvas
              ref={previewCanvasRef}
              width={VIEWPORT_SIZE}
              height={VIEWPORT_SIZE}
              className="pointer-events-none block h-full w-full"
            />

            {/* 위치·확대 모드일 때 연한 3x3 격자 가이드 */}
            {mode === 'position' && (
              <svg
                width={VIEWPORT_SIZE}
                height={VIEWPORT_SIZE}
                viewBox="0 0 260 260"
                className="pointer-events-none absolute inset-0"
                aria-hidden="true"
              >
                <g stroke="#18181B" strokeWidth="1" opacity="0.22">
                  <line x1="87" y1="0" x2="87" y2="260" />
                  <line x1="173" y1="0" x2="173" y2="260" />
                  <line x1="0" y1="87" x2="260" y2="87" />
                  <line x1="0" y1="173" x2="260" y2="173" />
                </g>
                <g stroke="#D94826" strokeWidth="1.5" opacity="0.75">
                  <line x1="120" y1="130" x2="140" y2="130" />
                  <line x1="130" y1="120" x2="130" y2="140" />
                </g>
              </svg>
            )}
          </div>

          {/* 배경 자동 지우기(누끼) ON/OFF + 강도 슬라이더 */}
          <div className="w-full space-y-2.5 rounded border border-[var(--border)] bg-[var(--bg)] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text)]">
                <Scissors className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span>배경 자동 지우기 (누끼)</span>
              </div>
              <button
                type="button"
                onClick={() => setRemoveBackground((prev) => !prev)}
                className={`h-7 rounded border px-2.5 text-xs font-extrabold transition-colors ${
                  removeBackground
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                }`}
              >
                {removeBackground ? 'ON' : 'OFF'}
              </button>
            </div>

            {removeBackground && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--muted)]">누끼 강도 (배경 제거 범위)</span>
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
                  aria-label="누끼 강도"
                  className="h-2 w-full cursor-pointer accent-[var(--accent)]"
                />
              </div>
            )}

            {/* 확대/축소 컨트롤 */}
            <div className="space-y-1.5 border-t border-[var(--border)] pt-2.5">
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
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleResetEraser}
                disabled={saving}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>지우개 초기화</span>
              </button>
              <button
                type="button"
                onClick={handleResetPosition}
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
            disabled={saving || !loadedImg}
            className="min-h-[46px] flex-1 rounded border border-[var(--accent)] bg-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent-text)] hover:opacity-95 disabled:opacity-50"
          >
            {saving ? '누끼 저장 중...' : '이대로 저장'}
          </button>
        </div>
      </div>
    </div>
  );
}
