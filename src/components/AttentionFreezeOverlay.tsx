import { useEffect } from 'react';
import { LogOut, Snowflake, Sparkles } from 'lucide-react';
import { playLobbyEnterSound } from '../domain/sound';

export interface AttentionFreezeOverlayProps {
  active: boolean;
  muted?: boolean;
  onEmergencyExit?: () => void;
}

/**
 * 선생님 원클릭 '집중! 얼음!' 학생 태블릿 일시 잠금 오버레이
 * - 전자칠판에서 선생님이 '집중! 얼음!'을 켜면 연결된 모든 학생 태블릿 터치를 차단하고
 *   초등 1~2학년 눈높이의 친근한 하늘빛 얼음 블록 안내를 띄운다. (이모지 0개 · Toy Block 스타일)
 */
export function AttentionFreezeOverlay({
  active,
  muted = false,
  onEmergencyExit,
}: AttentionFreezeOverlayProps) {
  useEffect(() => {
    if (active) {
      playLobbyEnterSound('room', muted);
    }
  }, [active, muted]);

  if (!active) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="선생님 집중 시간 안내"
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden bg-[#0EA5E9]/88 p-5 backdrop-blur-sm select-none"
      style={{ touchAction: 'none' }}
    >
      {/* 배경 눈송이 장식 (벡터 아이콘) */}
      <Snowflake
        className="pointer-events-none absolute top-8 left-8 h-16 w-16 animate-spin text-white/35"
        style={{ animationDuration: '12s' }}
        aria-hidden="true"
      />
      <Snowflake
        className="pointer-events-none absolute right-10 bottom-10 h-20 w-20 animate-spin text-white/30"
        style={{ animationDuration: '15s' }}
        aria-hidden="true"
      />
      <Sparkles
        className="pointer-events-none absolute top-14 right-14 h-12 w-12 text-[#FEF08A]/75"
        aria-hidden="true"
      />

      <div className="toy-block animate-pop-in relative flex w-full max-w-md flex-col items-center gap-4 bg-white px-6 py-8 text-center">
        <div className="flex h-22 w-22 items-center justify-center rounded-[28px] border-[4px] border-[#1e293b] bg-gradient-to-b from-[#BAE6FD] to-[#38BDF8] text-white shadow-[0_6px_0_#1e293b]">
          <Snowflake className="h-12 w-12 drop-shadow-[0_3px_0_#1e293b]" strokeWidth={2.5} aria-hidden="true" />
        </div>

        <span className="rounded-full border-[2.5px] border-[#1e293b] bg-[#FEF08A] px-4 py-1 text-sm font-black text-[#1e293b] shadow-[0_3px_0_#1e293b]">
          잠깐 멈춤! 선생님 시간
        </span>

        <h2
          className="font-jua leading-snug text-white"
          style={{
            fontSize: 'clamp(30px, 5vw, 44px)',
            paintOrder: 'stroke fill',
            WebkitTextStroke: '5px #1e293b',
            textShadow: '0 5px 0 #1e293b',
          }}
        >
          얼음! 선생님을 봐 주세요!
        </h2>

        <p className="text-base font-extrabold text-[#334155] sm:text-lg">
          선생님 말씀이 끝나면 화면이 다시 열려요.
        </p>

        {onEmergencyExit && (
          <button
            type="button"
            onClick={onEmergencyExit}
            className="toy-block-hud mt-2 inline-flex h-10 items-center gap-1.5 bg-[#F1F5F9] px-4 text-xs font-extrabold text-[#475569] hover:bg-[#E2E8F0]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>방 나가기</span>
          </button>
        )}
      </div>
    </div>
  );
}
