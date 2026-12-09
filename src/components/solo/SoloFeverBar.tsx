import { Flame, Heart, Sparkles } from 'lucide-react';

export interface SoloFeverBarProps {
  combo: number;
  threshold?: number;
  feverActive: boolean;
  feverRemainingSec?: number;
  openingHookActive?: boolean;
  rescueHint?: boolean;
}

/**
 * 솔로 3D 게임 상단 공용 무지개 피버 게이지 & 오프닝/하트 찬스 배너 (Toy Block 디자인 통일)
 * - 이모지 없이 깔끔한 벡터 아이콘 + 진남색 외곽선 입체 게이지로 저학년의 목표 의식을 자극한다.
 */
export function SoloFeverBar({
  combo,
  threshold = 5,
  feverActive,
  feverRemainingSec,
  openingHookActive = false,
  rescueHint = false,
}: SoloFeverBarProps) {
  const pct = feverActive
    ? 100
    : Math.max(0, Math.min(100, Math.round((combo / Math.max(1, threshold)) * 100)));

  return (
    <div className="pointer-events-none flex flex-wrap items-center justify-center gap-2">
      {/* 무지개 피버 게이지 알약 */}
      <div
        className={`inline-flex items-center gap-2 rounded-full border-[3px] border-[#1e293b] px-3 py-1 shadow-[0_4px_0_#1e293b] transition-transform ${
          feverActive ? 'scale-105 bg-[#FEF08A]' : 'bg-white/95'
        }`}
      >
        <Flame
          className={`h-4 w-4 shrink-0 ${
            feverActive ? 'fill-[#EF4444] text-[#EF4444]' : 'fill-[#F97316] text-[#1e293b]'
          }`}
          aria-hidden="true"
        />
        <div className="h-3 w-20 overflow-hidden rounded-full border-2 border-[#1e293b] bg-[#E2E8F0] sm:w-24">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${pct}%`,
              background: feverActive
                ? 'linear-gradient(90deg, #F43F5E, #FACC15, #4ADE80, #38BDF8, #C084FC)'
                : 'linear-gradient(90deg, #FACC15, #F97316)',
            }}
          />
        </div>
        <span className="font-hud text-xs text-[#1e293b]">
          {feverActive
            ? `피버 x2${typeof feverRemainingSec === 'number' ? ` (${Math.ceil(feverRemainingSec)}s)` : '!'}`
            : `${Math.min(combo, threshold)}/${threshold}`}
        </span>
      </div>

      {openingHookActive && !feverActive && (
        <span className="animate-pop-in font-hud inline-flex items-center gap-1 rounded-full border-[2.5px] border-[#1e293b] bg-[#FACC15] px-3 py-1 text-xs text-[#1e293b] shadow-[0_3px_0_#1e293b]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>보너스 출발!</span>
        </span>
      )}

      {rescueHint && (
        <span className="animate-pop-in font-hud inline-flex items-center gap-1 rounded-full border-[2.5px] border-[#1e293b] bg-[#FFE4E6] px-3 py-1 text-xs text-[#E11D48] shadow-[0_3px_0_#1e293b]">
          <Heart className="h-3.5 w-3.5 fill-[#FB7185] text-[#1e293b]" aria-hidden="true" />
          <span>회복 하트 등장!</span>
        </span>
      )}
    </div>
  );
}
