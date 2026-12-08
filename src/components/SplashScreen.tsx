import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

const TITLE_CHARS = ['원', '촌', '게', '임', '방'] as const;

/**
 * 원촌게임방 시작 스플래시 애니메이션 화면
 * - 맑은 하늘 도트 + 둥실 구름 + 반짝 별 무대
 * - 장난감 블록 게임패드·왕관 엠블럼이 탄성 있게 통통 튀어 오르며 등장
 * - "원촌게임방" 타이틀 글자별 파도타기 바운스 + 무지개 장난감 로딩 바
 * - 약 1.45초 경쾌한 템포 후 부드럽게 사라짐 (화면 터치 시 즉시 입장)
 */
export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 1250);
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 1620);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 220);
  };

  return (
    <div
      role="status"
      aria-label="원촌게임방 시작 화면"
      onClick={handleSkip}
      className={`toy-sky-bg fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden px-6 select-none transition-all duration-300 ease-out ${
        exiting ? 'pointer-events-none scale-105 opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      {/* 배경 둥실 구름 */}
      <div
        className="animate-splash-cloud-left pointer-events-none absolute top-[12%] left-[6%] h-14 w-36 rounded-full bg-white/85 blur-[0.5px] sm:h-16 sm:w-44"
        aria-hidden="true"
      />
      <div
        className="animate-splash-cloud-right pointer-events-none absolute top-[18%] right-[8%] h-12 w-32 rounded-full bg-white/80 blur-[0.5px] sm:h-14 sm:w-40"
        aria-hidden="true"
      />

      {/* 배경 반짝 별 파티클 */}
      <svg
        viewBox="0 0 24 24"
        className="animate-splash-sparkle pointer-events-none absolute top-[22%] left-[18%] h-8 w-8 sm:h-10 sm:w-10"
        style={{ animationDelay: '0.15s' }}
        aria-hidden="true"
      >
        <path
          d="M12 2 L14.8 9.2 L22 12 L14.8 14.8 L12 22 L9.2 14.8 L2 12 L9.2 9.2 Z"
          fill="#FEF08A"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className="animate-splash-sparkle pointer-events-none absolute top-[26%] right-[17%] h-7 w-7 sm:h-9 sm:w-9"
        style={{ animationDelay: '0.32s' }}
        aria-hidden="true"
      >
        <path
          d="M12 2 L14.8 9.2 L22 12 L14.8 14.8 L12 22 L9.2 14.8 L2 12 L9.2 9.2 Z"
          fill="#F472B6"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className="animate-splash-sparkle pointer-events-none absolute bottom-[26%] left-[22%] h-6 w-6 sm:h-8 sm:w-8"
        style={{ animationDelay: '0.48s' }}
        aria-hidden="true"
      >
        <path
          d="M12 2 L14.8 9.2 L22 12 L14.8 14.8 L12 22 L9.2 14.8 L2 12 L9.2 9.2 Z"
          fill="#4ADE80"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>

      {/* 하단 초록 잔디 언덕 */}
      <div
        className="pointer-events-none absolute -bottom-16 left-[-15%] h-40 w-[130%] rounded-t-[100%] border-t-[5px] border-[#1e293b] bg-gradient-to-b from-[#4ADE80] to-[#16A34A] sm:h-48"
        aria-hidden="true"
      />

      {/* 중앙 3D 장난감 블록 엠블럼 */}
      <div className="relative z-10 flex flex-col items-center gap-5 sm:gap-6">
        <div className="animate-splash-emblem relative">
          <div className="h-36 w-36 overflow-hidden rounded-[36px] border-[5px] border-[#1e293b] bg-[#38BDF8] shadow-[0_12px_0_#1e293b,0_20px_36px_rgba(30,41,59,0.28)] sm:h-44 sm:w-44 sm:rounded-[44px]">
            <img
              src="/icon.svg"
              alt="원촌게임방 로고"
              className="h-full w-full object-cover"
              draggable={false}
            />
          </div>
          {/* 엠블럼 주변 팡! 반짝 링 */}
          <span
            className="animate-splash-ring pointer-events-none absolute -inset-3 rounded-[46px] border-4 border-white/80 sm:rounded-[54px]"
            aria-hidden="true"
          />
        </div>

        {/* "원촌게임방" 글자별 파도타기 바운스 타이틀 */}
        <div className="flex items-center justify-center gap-1 sm:gap-1.5">
          {TITLE_CHARS.map((ch, idx) => (
            <span
              key={ch + idx}
              className="animate-splash-letter font-jua inline-block leading-none text-white"
              style={{
                fontSize: 'clamp(42px, 7.5vw, 68px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '7px #1e293b',
                textShadow: '0 6px 0 #1e293b',
                animationDelay: `${140 + idx * 75}ms`,
              }}
            >
              {ch}
            </span>
          ))}
        </div>

        {/* 무지개 장난감 로딩 바 */}
        <div className="mt-1 w-56 overflow-hidden rounded-full border-[3.5px] border-[#1e293b] bg-white p-1 shadow-[0_5px_0_#1e293b] sm:w-72">
          <div className="animate-splash-progress h-4 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#4ADE80] via-60% to-[#FACC15]" />
        </div>
      </div>
    </div>
  );
}
