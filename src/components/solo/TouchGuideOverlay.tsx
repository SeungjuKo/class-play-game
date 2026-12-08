import { useCallback, useEffect, useRef, useState } from 'react';

export type TouchGuideMode = 'drag-x' | 'swipe-jump' | 'tap' | 'joystick';

export interface TouchRippleItem {
  id: number;
  x: number;
  y: number;
}

export interface FloatingJoystickState {
  active: boolean;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
}

/**
 * 2초 자동 소멸 + 첫 터치 즉시 소멸 제스처 가이드 & 터치 리플 훅
 */
export function useTouchFeedback(active = true) {
  const [showGuide, setShowGuide] = useState<boolean>(active);
  const [ripples, setRipples] = useState<TouchRippleItem[]>([]);
  const nextRippleIdRef = useRef<number>(1);

  useEffect(() => {
    if (!active) {
      setShowGuide(false);
      return;
    }
    setShowGuide(true);
    const timer = window.setTimeout(() => {
      setShowGuide(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [active]);

  const dismissGuide = useCallback(() => {
    setShowGuide(false);
  }, []);

  const spawnRipple = useCallback((clientX: number, clientY: number, containerEl: HTMLElement | null) => {
    setShowGuide(false);
    if (!containerEl) return;
    const rect = containerEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const id = nextRippleIdRef.current++;
    setRipples((prev) => [...prev.slice(-4), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 460);
  }, []);

  return { showGuide, dismissGuide, ripples, spawnRipple };
}

interface TouchGuideOverlayProps {
  visible: boolean;
  mode: TouchGuideMode;
  label: string;
  ripples?: TouchRippleItem[];
  joystick?: FloatingJoystickState | null;
}

/**
 * 3D 캔버스 위 오버레이:
 * 1) 2초 직관 손가락 제스처 가이드 (첫 터치 시 즉시 부드럽게 소멸)
 * 2) 터치 위치 은은한 물결(Ripple) 피드백
 * 3) 플로팅 가상 조이스틱 시각화 (360° 아레나 게임용)
 */
export function TouchGuideOverlay({
  visible,
  mode,
  label,
  ripples = [],
  joystick = null,
}: TouchGuideOverlayProps) {
  const handAnimClass =
    mode === 'drag-x'
      ? 'animate-touch-hand-drag'
      : mode === 'swipe-jump'
        ? 'animate-touch-hand-swipe'
        : mode === 'joystick'
          ? 'animate-touch-hand-orbit'
          : 'animate-touch-hand-tap';

  const knobOffset = joystick?.active
    ? (() => {
        const dx = joystick.currentX - joystick.originX;
        const dy = joystick.currentY - joystick.originY;
        const dist = Math.hypot(dx, dy);
        const maxR = 38;
        if (dist <= maxR || dist === 0) return { x: dx, y: dy };
        return { x: (dx / dist) * maxR, y: (dy / dist) * maxR };
      })()
    : { x: 0, y: 0 };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none">
      {/* 1) 터치 물결(Ripple) 피드백 */}
      {ripples.map((r) => (
        <span
          key={r.id}
          className="animate-touch-ripple absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white/90 bg-[#FACC15]/25"
          style={{ left: r.x, top: r.y, width: 54, height: 54 }}
        />
      ))}

      {/* 2) 플로팅 가상 조이스틱 (손가락이 닿은 위치에만 반투명 표시) */}
      {joystick?.active && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: joystick.originX, top: joystick.originY }}
        >
          <div className="flex h-28 w-28 items-center justify-center rounded-full border-[3px] border-white/80 bg-[#0F172A]/25 backdrop-blur-[2px]">
            <div
              className="h-12 w-12 rounded-full border-[3px] border-[#1e293b] bg-[#FACC15]/90 shadow-[0_3px_0_#1e293b]"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>
        </div>
      )}

      {/* 3) 2초 직관 제스처 가이드 (화면 중앙 하단, 첫 터치 시 즉시 사라짐) */}
      <div
        className={`absolute right-4 bottom-6 left-4 flex justify-center transition-opacity duration-300 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="inline-flex items-center gap-3 rounded-full border-[3px] border-[#1e293b] bg-white/92 px-5 py-2.5 shadow-[0_5px_0_rgba(30,41,59,0.55)] backdrop-blur-xs">
          {/* 귀여운 손가락 터치 SVG 아이콘 */}
          <svg
            viewBox="0 0 40 40"
            className={`h-8 w-8 shrink-0 ${handAnimClass}`}
            aria-hidden="true"
          >
            <circle cx="19" cy="11" r="7" fill="#FACC15" opacity="0.45" />
            <path
              d="M16 20 V11 A3 3 0 0 1 22 11 V18 A2.5 2.5 0 0 1 26.5 19.5 V21 A2.5 2.5 0 0 1 30.5 23 V28 C30.5 33 26.5 36 21 36 H18 C13 36 10 32.5 10 28 V23.5 A2.5 2.5 0 0 1 15 23.5 V20 Z"
              fill="#FFFBEB"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-jua text-lg text-[#1e293b] sm:text-xl">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}
