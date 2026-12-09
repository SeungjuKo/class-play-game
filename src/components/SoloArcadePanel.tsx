import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Star,
  Trophy,
} from 'lucide-react';
import {
  loadSoloHighScores,
  saveSoloHighScore,
  type SoloGameId,
} from '../data/storage';
import { getStudentCoins } from '../domain/shopCatalog';
import { playSoundEffect } from '../domain/sound';
import type { StudentProfile } from '../domain/types';
import { ConfettiBurst } from './ConfettiBurst';
import { CoinSvg } from './ShopItemArt';
import { StudentAvatar } from './StudentAvatar';
import { getDifficultyTuning, type SoloDifficulty } from './solo/soloDifficulty';

const SoloBumper3D = lazy(() =>
  import('./solo/SoloBumper3D').then((m) => ({ default: m.SoloBumper3D })),
);
const SoloCatch3D = lazy(() =>
  import('./solo/SoloCatch3D').then((m) => ({ default: m.SoloCatch3D })),
);
const SoloClaw3D = lazy(() =>
  import('./solo/SoloClaw3D').then((m) => ({ default: m.SoloClaw3D })),
);
const SoloCoaster3D = lazy(() =>
  import('./solo/SoloCoaster3D').then((m) => ({ default: m.SoloCoaster3D })),
);
const SoloFroggy3D = lazy(() =>
  import('./solo/SoloFroggy3D').then((m) => ({ default: m.SoloFroggy3D })),
);
const SoloFruit3D = lazy(() =>
  import('./solo/SoloFruit3D').then((m) => ({ default: m.SoloFruit3D })),
);
const SoloMemory3D = lazy(() =>
  import('./solo/SoloMemory3D').then((m) => ({ default: m.SoloMemory3D })),
);
const SoloMeteor3D = lazy(() =>
  import('./solo/SoloMeteor3D').then((m) => ({ default: m.SoloMeteor3D })),
);
const SoloMole3D = lazy(() =>
  import('./solo/SoloMole3D').then((m) => ({ default: m.SoloMole3D })),
);
const SoloRunner3D = lazy(() =>
  import('./solo/SoloRunner3D').then((m) => ({ default: m.SoloRunner3D })),
);
const SoloSlide3D = lazy(() =>
  import('./solo/SoloSlide3D').then((m) => ({ default: m.SoloSlide3D })),
);
const SoloStack3D = lazy(() =>
  import('./solo/SoloStack3D').then((m) => ({ default: m.SoloStack3D })),
);
const SoloWhack3D = lazy(() =>
  import('./solo/SoloWhack3D').then((m) => ({ default: m.SoloWhack3D })),
);

export interface SoloArcadePanelProps {
  student: StudentProfile;
  muted: boolean;
  onEarnCoins: (earnedCoins: number) => void;
  onOpenShop?: () => void;
  onPlayingChange?: (isPlaying: boolean) => void;
  onSoloGameFinished?: (result: {
    gameId: SoloGameId;
    score: number;
    earnedCoins: number;
    isNewRecord: boolean;
  }) => void;
}

interface SoloGameMeta {
  id: SoloGameId;
  code: string;
  title: string;
  stars: number;
  blockGradient: string;
}

const SOLO_GAMES: SoloGameMeta[] = [
  {
    id: 'runner',
    code: 'S1',
    title: '3D 황금 달리기',
    stars: 2,
    blockGradient: 'from-[#FDE047] to-[#F59E0B]',
  },
  {
    id: 'whack',
    code: 'S2',
    title: '슬라임 팡팡',
    stars: 1,
    blockGradient: 'from-[#86EFAC] to-[#16A34A]',
  },
  {
    id: 'catch',
    code: 'S3',
    title: '하늘 별 받기',
    stars: 1,
    blockGradient: 'from-[#7DD3FC] to-[#0284C7]',
  },
  {
    id: 'stack',
    code: 'S4',
    title: '무지개 블록 쌓기',
    stars: 3,
    blockGradient: 'from-[#C4B5FD] to-[#7C3AED]',
  },
  {
    id: 'memory',
    code: 'S5',
    title: '보물 카드 짝찾기',
    stars: 1,
    blockGradient: 'from-[#FDBA74] to-[#EA580C]',
  },
  {
    id: 'meteor',
    code: 'S6',
    title: '로켓 부스터 슈터',
    stars: 2,
    blockGradient: 'from-[#A5B4FC] to-[#4F46E5]',
  },
  {
    id: 'bumper',
    code: 'S7',
    title: '범퍼 아레나 팡팡',
    stars: 2,
    blockGradient: 'from-[#F9A8D4] to-[#DB2777]',
  },
  {
    id: 'slide',
    code: 'S8',
    title: '무지개 터보 슬라이드',
    stars: 3,
    blockGradient: 'from-[#5EEAD4] to-[#0D9488]',
  },
  {
    id: 'claw',
    code: 'S9',
    title: '3D 장난감 인형뽑기',
    stars: 1,
    blockGradient: 'from-[#FBCFE8] to-[#EC4899]',
  },
  {
    id: 'coaster',
    code: 'S10',
    title: '3D 무지개 코스터 점프',
    stars: 3,
    blockGradient: 'from-[#93C5FD] to-[#2563EB]',
  },
  {
    id: 'mole',
    code: 'S11',
    title: '3D 두더지 해머 대소동',
    stars: 2,
    blockGradient: 'from-[#FDE68A] to-[#D97706]',
  },
  {
    id: 'fruit',
    code: 'S12',
    title: '3D 과일 닌자 팡팡',
    stars: 2,
    blockGradient: 'from-[#FCA5A5] to-[#EF4444]',
  },
  {
    id: 'froggy',
    code: 'S13',
    title: '3D 개구리 징검다리',
    stars: 2,
    blockGradient: 'from-[#6EE7B7] to-[#059669]',
  },
];

function SoloGameIconSvg({
  id,
  className = 'h-[clamp(84px,16dvh,148px)] w-[clamp(100px,20dvh,176px)] max-w-full',
}: {
  id: SoloGameId;
  className?: string;
}) {
  switch (id) {
    case 'runner':
      // S1. 꼬불꼬불 긴 황금 길 + 공이 그 위를 달리는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 외곽 테두리 도로 */}
          <path
            d="M 16 90 C 12 68, 102 72, 100 50 C 98 30, 22 36, 26 16 C 28 9, 58 8, 86 12"
            fill="none"
            stroke="#1e293b"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 황금빛 도로 내부 */}
          <path
            d="M 16 90 C 12 68, 102 72, 100 50 C 98 30, 22 36, 26 16 C 28 9, 58 8, 86 12"
            fill="none"
            stroke="#FEF3C7"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 주황 점선 중앙선 */}
          <path
            d="M 16 90 C 12 68, 102 72, 100 50 C 98 30, 22 36, 26 16 C 28 9, 58 8, 86 12"
            fill="none"
            stroke="#F97316"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="solo-speed-dash"
          />
          {/* 도착 깃발 */}
          <g transform="translate(88, 4)">
            <line x1="2" y1="2" x2="2" y2="20" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
            <path d="M 3 3 L 18 7 L 3 13 Z" fill="#EF4444" stroke="#1e293b" strokeWidth="2.2" strokeLinejoin="round" />
          </g>
          {/* 길 위를 굴러 달리는 황금 공 */}
          <g>
            <animateMotion
              dur="2.5s"
              repeatCount="indefinite"
              path="M 16 90 C 12 68, 102 72, 100 50 C 98 30, 22 36, 26 16 C 28 9, 58 8, 86 12"
            />
            <circle cx="0" cy="0" r="11" fill="#FACC15" stroke="#1e293b" strokeWidth="3" />
            <circle cx="-3.5" cy="-3.5" r="3.2" fill="#FEF9C3" />
            <circle cx="3" cy="2" r="1.8" fill="#D97706" />
          </g>
        </svg>
      );
    case 'whack':
      // S2. 슬라임이 제자리에서 통통 튀는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 바닥 그림자 */}
          <ellipse cx="60" cy="88" rx="34" ry="7" fill="#1e293b" className="solo-slime-shadow" />
          {/* 제자리 통통 튀는 슬라임 본체 */}
          <g className="solo-slime-body">
            <path
              d="M 60 20 C 66 29 71 32 68 38 C 86 40 96 52 96 68 C 96 81 82 86 60 86 C 38 86 24 81 24 68 C 24 52 34 40 52 38 C 49 32 54 28 60 20 Z"
              fill="#4ADE80"
              stroke="#1e293b"
              strokeWidth="3.6"
              strokeLinejoin="round"
            />
            {/* 말랑 하이라이트 */}
            <ellipse cx="44" cy="52" rx="7" ry="4.2" transform="rotate(-24 44 52)" fill="#DCFCE7" />
            <circle cx="37" cy="60" r="2.6" fill="#DCFCE7" />
            {/* 귀여운 눈과 볼터치 */}
            <circle cx="47" cy="63" r="4.4" fill="#1e293b" />
            <circle cx="73" cy="63" r="4.4" fill="#1e293b" />
            <circle cx="45.6" cy="61.4" r="1.6" fill="#FFFFFF" />
            <circle cx="71.6" cy="61.4" r="1.6" fill="#FFFFFF" />
            <ellipse cx="38" cy="70" rx="5" ry="2.8" fill="#FB7185" opacity="0.65" />
            <ellipse cx="82" cy="70" rx="5" ry="2.8" fill="#FB7185" opacity="0.65" />
            <path d="M 52 71 Q 60 78 68 71" fill="none" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'catch':
      // S3. 하늘에서 별들이 떨어지고 아래 바구니가 받는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 떨어지는 별 1 (중앙 대형) */}
          <g className="solo-star-fall-1">
            <polygon
              points="60,8 65.5,20.5 79,21.8 68.8,30.6 71.8,44 60,36.8 48.2,44 51.2,30.6 41,21.8 54.5,20.5"
              fill="#FACC15"
              stroke="#1e293b"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <circle cx="57" cy="24" r="2.2" fill="#FEF9C3" />
          </g>
          {/* 떨어지는 별 2 (왼쪽) */}
          <g className="solo-star-fall-2">
            <polygon
              points="30,10 33.8,18.5 43,19.4 36,25.5 38,34.5 30,29.6 22,34.5 24,25.5 17,19.4 26.2,18.5"
              fill="#FDE047"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          </g>
          {/* 떨어지는 별 3 (오른쪽) */}
          <g className="solo-star-fall-3">
            <polygon
              points="91,12 94.6,20 103,20.8 96.6,26.4 98.5,34.8 91,30.2 83.5,34.8 85.4,26.4 79,20.8 87.4,20"
              fill="#FBBF24"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          </g>
          {/* 별을 받는 하단 바구니 */}
          <g className="solo-basket-sway">
            <path
              d="M 28 74 L 92 74 L 84 92 Q 60 96 36 92 Z"
              fill="#FFFFFF"
              stroke="#1e293b"
              strokeWidth="3.4"
              strokeLinejoin="round"
            />
            <rect x="24" y="69" width="72" height="9" rx="4.5" fill="#F97316" stroke="#1e293b" strokeWidth="3" />
            <line x1="48" y1="78" x2="50" y2="91" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="60" y1="78" x2="60" y2="92" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="72" y1="78" x2="70" y2="91" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'stack':
      // S4. 무지개 블록이 위에서 차곡차곡 쌓이는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 바닥 고정 1층 빨강 블록 */}
          <rect x="18" y="76" width="84" height="16" rx="4" fill="#FB7185" stroke="#1e293b" strokeWidth="3.2" />
          <line x1="24" y1="81" x2="96" y2="81" stroke="#FECDD3" strokeWidth="2.4" strokeLinecap="round" />
          {/* 2층 주황 블록 */}
          <g className="solo-stack-1">
            <rect x="24" y="59" width="72" height="16" rx="4" fill="#FB923C" stroke="#1e293b" strokeWidth="3.2" />
            <line x1="30" y1="64" x2="90" y2="64" stroke="#FED7AA" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          {/* 3층 노랑 블록 */}
          <g className="solo-stack-2">
            <rect x="30" y="42" width="60" height="16" rx="4" fill="#FACC15" stroke="#1e293b" strokeWidth="3.2" />
            <line x1="36" y1="47" x2="84" y2="47" stroke="#FEF08A" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          {/* 4층 초록 블록 */}
          <g className="solo-stack-3">
            <rect x="36" y="25" width="48" height="16" rx="4" fill="#4ADE80" stroke="#1e293b" strokeWidth="3.2" />
            <line x1="42" y1="30" x2="78" y2="30" stroke="#BBF7D0" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          {/* 5층 하늘 블록 */}
          <g className="solo-stack-4">
            <rect x="43" y="8" width="34" height="16" rx="4" fill="#38BDF8" stroke="#1e293b" strokeWidth="3.2" />
            <line x1="49" y1="13" x2="71" y2="13" stroke="#BAE6FD" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'memory':
      // S5. 보물 카드 2장이 위아래로 계속 바뀌는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 카드 A (뒷면 보물 카드) */}
          <g className="solo-card-swap-a">
            <rect x="26" y="24" width="46" height="54" rx="8" fill="#92400E" stroke="#1e293b" strokeWidth="3.4" />
            <rect x="32" y="30" width="34" height="42" rx="4" fill="#B45309" stroke="#FDE68A" strokeWidth="2" strokeDasharray="4 3" />
            <text
              x="49"
              y="60"
              textAnchor="middle"
              fill="#FEF08A"
              fontSize="26"
              fontWeight="900"
              fontFamily="Jua, sans-serif"
            >
              ?
            </text>
          </g>
          {/* 카드 B (앞면 황금 별 카드) */}
          <g className="solo-card-swap-b">
            <rect x="48" y="24" width="46" height="54" rx="8" fill="#FEF9C3" stroke="#1e293b" strokeWidth="3.4" />
            <polygon
              points="71,34 75.2,43.8 86,44.8 77.8,51.8 80.2,62.4 71,56.8 61.8,62.4 64.2,51.8 56,44.8 66.8,43.8"
              fill="#FACC15"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      );
    case 'meteor':
      // S6. 실제로 뒤에 부스터 불꽃과 연기가 힘차게 분출되는 로켓 슈터
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 분홍 운석 타깃 */}
          <g transform="translate(92, 18)">
            <circle cx="0" cy="0" r="11" fill="#F472B6" stroke="#1e293b" strokeWidth="3" />
            <circle cx="-3" cy="-3" r="3" fill="#FBCFE8" />
            <circle cx="4" cy="3" r="2.2" fill="#DB2777" />
          </g>
          {/* 뒤로 뿜어져 나오는 연기 구름 */}
          <circle cx="34" cy="70" r="8" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.2" className="solo-booster-puff-1" />
          <circle cx="42" cy="74" r="6.5" fill="#E0F2FE" stroke="#1e293b" strokeWidth="2" className="solo-booster-puff-2" />
          {/* 대각선으로 솟구치는 로켓 본체 + 부스터 */}
          <g className="solo-rocket-vibe">
            {/* 바깥쪽 주황/빨강 부스터 불꽃 */}
            <g className="solo-booster-flame">
              <path
                d="M 42 54 L 16 86 L 52 64 Z"
                fill="#F97316"
                stroke="#1e293b"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d="M 44 56 L 26 77 L 50 62 Z"
                fill="#FDE047"
              />
            </g>
            {/* 로켓 날개 */}
            <path d="M 46 44 L 30 50 L 42 60 Z" fill="#EF4444" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M 62 60 L 56 76 L 46 64 Z" fill="#EF4444" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
            {/* 로켓 몸체 */}
            <path
              d="M 82 22 C 74 22 58 30 44 46 L 60 62 C 76 48 84 32 82 22 Z"
              fill="#F8FAFC"
              stroke="#1e293b"
              strokeWidth="3.4"
              strokeLinejoin="round"
            />
            {/* 앞코(노즈콘) */}
            <path
              d="M 82 22 C 76 22 70 25 65 29 L 77 41 C 81 36 83 28 82 22 Z"
              fill="#38BDF8"
              stroke="#1e293b"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {/* 동그란 창문 */}
            <circle cx="62" cy="44" r="7" fill="#38BDF8" stroke="#1e293b" strokeWidth="2.8" />
            <circle cx="60" cy="42" r="2.3" fill="#E0F2FE" />
            {/* 부스터 노즐 */}
            <path d="M 43 49 L 38 55 L 51 68 L 57 63 Z" fill="#64748B" stroke="#1e293b" strokeWidth="2.8" strokeLinejoin="round" />
          </g>
        </svg>
      );
    case 'bumper':
      // S7. 원형 아레나 안에서 공 2개가 서로 부딪히며 팡! 튕기는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 원형 아레나 링 */}
          <circle cx="60" cy="50" r="42" fill="#FEF3C7" stroke="#1e293b" strokeWidth="4.5" />
          <circle cx="60" cy="50" r="32" fill="none" stroke="#F59E0B" strokeWidth="2.6" strokeDasharray="7 5" />
          {/* 왼쪽 분홍 범퍼 공 */}
          <g className="solo-bumper-left">
            <circle cx="48" cy="50" r="16" fill="#EC4899" stroke="#1e293b" strokeWidth="3.2" />
            <circle cx="43" cy="44" r="4" fill="#FBCFE8" />
            <circle cx="53" cy="48" r="2.6" fill="#1e293b" />
            <circle cx="53" cy="54" r="2.6" fill="#1e293b" />
          </g>
          {/* 오른쪽 초록 범퍼 공 */}
          <g className="solo-bumper-right">
            <circle cx="72" cy="50" r="15" fill="#4ADE80" stroke="#1e293b" strokeWidth="3.2" />
            <circle cx="77" cy="44" r="3.8" fill="#DCFCE7" />
            <circle cx="67" cy="48" r="2.5" fill="#1e293b" />
            <circle cx="67" cy="54" r="2.5" fill="#1e293b" />
          </g>
          {/* 충돌 순간 번쩍이는 중앙 충격 스파크 */}
          <g className="solo-bumper-spark">
            <polygon
              points="60,26 64,41 79,44 66,52 70,67 60,57 50,67 54,52 41,44 56,41"
              fill="#FACC15"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      );
    case 'slide':
      // S8. 역동적인 3색 무지개 터보 슬라이드 + 스피드 라인 + 질주하는 터보 레이서
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          {/* 속도선 (바람 가르는 느낌) */}
          <line x1="16" y1="14" x2="46" y2="14" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" className="solo-speed-dash" />
          <line x1="74" y1="22" x2="108" y2="22" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" className="solo-speed-dash" />
          {/* 외곽 그림자 레일 */}
          <path
            d="M 10 24 C 38 18, 44 74, 78 68 C 94 65, 102 74, 110 86"
            fill="none"
            stroke="#1e293b"
            strokeWidth="30"
            strokeLinecap="round"
          />
          {/* 빨강 레인 */}
          <path
            d="M 10 18 C 38 12, 44 68, 78 62 C 94 59, 102 68, 110 80"
            fill="none"
            stroke="#FB7185"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {/* 노랑 레인 */}
          <path
            d="M 10 25 C 38 19, 44 75, 78 69 C 94 66, 102 75, 110 87"
            fill="none"
            stroke="#FACC15"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {/* 하늘 레인 */}
          <path
            d="M 10 32 C 38 26, 44 82, 78 76 C 94 73, 102 82, 110 94"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {/* 반짝이는 부스트 화살표 */}
          <path d="M 32 34 L 40 40 L 32 46" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" className="solo-chevron-1" />
          <path d="M 54 62 L 64 66 L 56 74" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" className="solo-chevron-2" />
          <path d="M 86 64 L 96 70 L 88 78" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" className="solo-chevron-3" />
          {/* 무지개 트랙 위를 슝— 미끄러져 내려오는 터보 레이서 */}
          <g>
            <animateMotion
              dur="1.45s"
              repeatCount="indefinite"
              path="M 10 25 C 38 19, 44 75, 78 69 C 94 66, 102 75, 110 87"
            />
            <circle cx="0" cy="0" r="10.5" fill="#FFFFFF" stroke="#1e293b" strokeWidth="3.2" />
            <circle cx="0" cy="0" r="5.5" fill="#EC4899" />
            <circle cx="-2.5" cy="-2.5" r="2.2" fill="#FFFFFF" />
          </g>
        </svg>
      );
    case 'claw':
      // S9. 크레인 집게가 내려와 캡슐·황금 곰인형을 집는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          <rect x="14" y="10" width="92" height="80" rx="14" fill="#FFFDF9" stroke="#1e293b" strokeWidth="4" />
          <line x1="18" y1="22" x2="102" y2="22" stroke="#EF4444" strokeWidth="6" strokeLinecap="round" />
          <g className="solo-basket-sway">
            <line x1="60" y1="22" x2="60" y2="48" stroke="#475569" strokeWidth="4" />
            <circle cx="60" cy="48" r="7" fill="#EF4444" stroke="#1e293b" strokeWidth="3" />
            <path d="M54 52 L44 68 L52 72" fill="none" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M66 52 L76 68 L68 72" fill="none" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="60" cy="68" r="11" fill="#FACC15" stroke="#1e293b" strokeWidth="3" />
          </g>
          <circle cx="34" cy="76" r="10" fill="#38BDF8" stroke="#1e293b" strokeWidth="3" />
          <circle cx="86" cy="76" r="10" fill="#F472B6" stroke="#1e293b" strokeWidth="3" />
        </svg>
      );
    case 'coaster':
      // S10. 구름 위 무지개 레일을 카트가 점프하며 별 고리를 통과하는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          <path d="M8 76 Q34 52 54 74" fill="none" stroke="#FB7185" strokeWidth="9" strokeLinecap="round" />
          <path d="M72 74 Q94 54 112 72" fill="none" stroke="#38BDF8" strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="64" cy="36" rx="16" ry="16" fill="none" stroke="#FACC15" strokeWidth="6" />
          <g className="solo-slime-body">
            <rect x="40" y="42" width="32" height="18" rx="6" fill="#EF4444" stroke="#1e293b" strokeWidth="3.2" />
            <circle cx="48" cy="62" r="5" fill="#1e293b" />
            <circle cx="64" cy="62" r="5" fill="#1e293b" />
            <circle cx="56" cy="36" r="8" fill="#FEF08A" stroke="#1e293b" strokeWidth="2.8" />
          </g>
        </svg>
      );
    case 'mole':
      // S11. 두더지 + 거대 빨강 뿅망치 타격 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          <ellipse cx="56" cy="82" rx="34" ry="10" fill="#92400E" stroke="#1e293b" strokeWidth="3.5" />
          <g className="solo-slime-body">
            <path d="M36 80 V52 A20 20 0 0 1 76 52 V80 Z" fill="#B45309" stroke="#1e293b" strokeWidth="3.4" />
            <path d="M36 52 A20 18 0 0 1 76 52 Z" fill="#38BDF8" stroke="#1e293b" strokeWidth="3.2" />
            <circle cx="48" cy="60" r="3" fill="#1e293b" />
            <circle cx="64" cy="60" r="3" fill="#1e293b" />
            <circle cx="56" cy="66" r="4" fill="#FB7185" />
          </g>
          <g className="solo-card-swap-a">
            <rect x="74" y="16" width="28" height="18" rx="6" fill="#EF4444" stroke="#1e293b" strokeWidth="3.2" />
            <line x1="88" y1="34" x2="88" y2="56" stroke="#FACC15" strokeWidth="6" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'fruit':
      // S12. 수박·파인애플을 무지개 칼날이 싹둑 가르는 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          <g className="solo-bumper-left">
            <path d="M22 60 A26 26 0 0 1 68 38 Z" fill="#EF4444" stroke="#16A34A" strokeWidth="6" />
          </g>
          <g className="solo-bumper-right">
            <path d="M74 44 A26 26 0 0 1 30 68 Z" fill="#EF4444" stroke="#16A34A" strokeWidth="6" />
          </g>
          <path d="M14 82 Q60 44 108 16" fill="none" stroke="#FACC15" strokeWidth="7" strokeLinecap="round" className="solo-speed-dash" />
          <circle cx="94" cy="24" r="6" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.4" />
        </svg>
      );
    case 'froggy':
      // S13. 강물 위 연잎·오리배를 통통 건너는 개구리 징검다리 애니메이션
      return (
        <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
          <rect x="8" y="42" width="104" height="46" rx="14" fill="#38BDF8" stroke="#1e293b" strokeWidth="3.5" />
          <ellipse cx="34" cy="72" rx="18" ry="8" fill="#4ADE80" stroke="#1e293b" strokeWidth="3" />
          <ellipse cx="86" cy="60" rx="18" ry="8" fill="#FACC15" stroke="#1e293b" strokeWidth="3" />
          <g className="solo-slime-body">
            <circle cx="60" cy="48" r="16" fill="#22C55E" stroke="#1e293b" strokeWidth="3.4" />
            <circle cx="52" cy="36" r="6" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.6" />
            <circle cx="68" cy="36" r="6" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.6" />
            <circle cx="52" cy="36" r="2.5" fill="#1e293b" />
            <circle cx="68" cy="36" r="2.5" fill="#1e293b" />
          </g>
        </svg>
      );
  }
}

interface SoloFinishState {
  gameId: SoloGameId;
  score: number;
  summary: string;
  earnedCoins: number;
  newRecordBonusCoins: number;
  isNewRecord: boolean;
}

const NEW_RECORD_BONUS_COINS = 25;

/**
 * 재사용 가능한 혼자 놀기 3D 오락실 패널
 * - 13종 3D 미니게임 허브(React.lazy 동적 분할) + 세션 가드 + 결과/코인 지급/Space 즉시 재시작
 * - /play 학생 통합 화면 및 /solo 독립 페이지에서 공용 사용
 */
export function SoloArcadePanel({
  student,
  muted,
  onEarnCoins,
  onOpenShop,
  onPlayingChange,
  onSoloGameFinished,
}: SoloArcadePanelProps) {
  const [activeGameId, setActiveGameId] = useState<SoloGameId | null>(null);
  const [difficulty, setDifficulty] = useState<SoloDifficulty>('normal');
  const [difficultyPicked, setDifficultyPicked] = useState<boolean>(false);
  const [playKey, setPlayKey] = useState<number>(0);
  const [finishState, setFinishState] = useState<SoloFinishState | null>(null);
  const [highScores, setHighScores] = useState<Record<SoloGameId, number>>(() =>
    loadSoloHighScores(),
  );
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const stageOverlayRef = useRef<HTMLDivElement | null>(null);
  // Ghost Finish 방지용 세션 토큰 (나가기/언마운트/재시작 시 즉시 무효화)
  const activeSessionIdRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      activeSessionIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const target = stageOverlayRef.current ?? document.documentElement;
        if (target.requestFullscreen) {
          await target.requestFullscreen();
        }
      }
    } catch {
      // 일부 모바일 브라우저는 Fullscreen API 미지원 (이미 풀-뷰포트 오버레이로 꽉 차 있음)
    }
  };

  const exitActiveGame = () => {
    activeSessionIdRef.current += 1;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setActiveGameId(null);
    setDifficultyPicked(false);
    setFinishState(null);
  };

  // 실제 3D 게임 플레이 중인지 여부를 상위에 알림
  const isPlayingGame = activeGameId !== null && difficultyPicked && finishState === null;
  useEffect(() => {
    onPlayingChange?.(isPlayingGame);
  }, [isPlayingGame, onPlayingChange]);

  // 플레이어 학생이 바뀌면 진행 중이던 게임을 새 캐릭터로 리셋
  useEffect(() => {
    if (activeGameId) {
      const nextSession = activeSessionIdRef.current + 1;
      activeSessionIdRef.current = nextSession;
      setFinishState(null);
      setPlayKey(nextSession);
    }
  }, [student.id]);

  // 게임 카드 클릭 → 게임 내부 난이도 선택 화면으로 진입
  const handleOpenGameDifficulty = useCallback(
    (gameId: SoloGameId) => {
      activeSessionIdRef.current += 1;
      playSoundEffect('pop', muted);
      setFinishState(null);
      setActiveGameId(gameId);
      setDifficultyPicked(false);
    },
    [muted],
  );

  // 난이도 선택 또는 다시 하기 → 즉시 3D 게임 실행
  const handleStartGame = useCallback(
    (gameId: SoloGameId, nextDifficulty?: SoloDifficulty) => {
      playSoundEffect('boost', muted);
      if (nextDifficulty) {
        setDifficulty(nextDifficulty);
      }
      const nextSession = activeSessionIdRef.current + 1;
      activeSessionIdRef.current = nextSession;
      setFinishState(null);
      setActiveGameId(gameId);
      setDifficultyPicked(true);
      setPlayKey(nextSession);
    },
    [muted],
  );

  // 결과/게임오버 화면에서 Space / Enter 키로 0.5초 내 즉시 재시작 (Instant Restart)
  useEffect(() => {
    if (!finishState) return;
    const handleRestartKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleStartGame(finishState.gameId);
      }
    };
    window.addEventListener('keydown', handleRestartKey);
    return () => window.removeEventListener('keydown', handleRestartKey);
  }, [finishState, handleStartGame]);

  const handleFinishGame = useCallback(
    (result: { score: number; summary: string }, sessionId: number) => {
      // 이미 나갔거나 재시작된 이전 세션의 지연 콜백(Ghost Finish) 차단
      if (!activeGameId || sessionId !== activeSessionIdRef.current) return;
      // 동일 세션의 중복 종료 호출 차단
      activeSessionIdRef.current += 1;

      const prevBest = highScores[activeGameId] ?? 0;
      const updatedHighScores = saveSoloHighScore(activeGameId, result.score);
      setHighScores(updatedHighScores);

      const isNewRecord = result.score > prevBest && result.score > 0;
      const tuning = getDifficultyTuning(difficulty);
      const baseCoins = Math.max(
        10,
        Math.min(45, 10 + Math.floor(result.score / 10)),
      );
      const newRecordBonusCoins = isNewRecord ? NEW_RECORD_BONUS_COINS : 0;
      const earnedCoins = Math.round(baseCoins * tuning.coinMult) + newRecordBonusCoins;

      onEarnCoins(earnedCoins);
      onSoloGameFinished?.({
        gameId: activeGameId,
        score: result.score,
        earnedCoins,
        isNewRecord,
      });

      setFinishState({
        gameId: activeGameId,
        score: result.score,
        summary: `[${tuning.label}] ${result.summary}`,
        earnedCoins,
        newRecordBonusCoins,
        isNewRecord,
      });
      setConfettiKey((k) => k + 1);
    },
    [activeGameId, difficulty, highScores, onEarnCoins, onSoloGameFinished],
  );

  const activeMeta = activeGameId
    ? SOLO_GAMES.find((g) => g.id === activeGameId) ?? null
    : null;

  // 1) 게임 완료 결과 화면 (하늘 도트 Toy Block 풀스크린)
  if (finishState) {
    return (
      <div className="toy-sky-bg fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 select-none">
        <section className="toy-block relative mx-auto w-full max-w-xl overflow-hidden bg-white p-5 text-center sm:p-8">
          <ConfettiBurst triggerKey={confettiKey} />

          <div className="mb-3 flex items-center justify-center gap-2">
            <span className="rounded-full border-[2.5px] border-[#1e293b] bg-[#E0F2FE] px-3.5 py-1 text-xs font-extrabold text-[#0369A1]">
              {activeMeta?.title}
            </span>
            {finishState.isNewRecord && (
              <span className="animate-pop-in font-hud game-text-3d-sm inline-flex items-center gap-1 rounded-full border-[2.5px] border-[#1e293b] bg-[#FACC15] px-3.5 py-1 text-xs text-white">
                <Trophy className="h-3.5 w-3.5 text-[#1e293b]" aria-hidden="true" />
                <span>신기록 달성!</span>
              </span>
            )}
          </div>

          <div className="my-4 flex flex-col items-center gap-2">
            <StudentAvatar student={student} size={108} hideShadow />
            <span
              className="font-jua text-2xl leading-none tracking-wide text-white sm:text-3xl"
              style={{
                paintOrder: 'stroke fill',
                WebkitTextStroke: '4px #1e293b',
                textShadow: '0 3px 0 #1e293b',
              }}
            >
              {student.name}
            </span>
          </div>

          <h2 className="animate-pop-in font-hud game-text-3d text-3xl tracking-tight text-[#FACC15] sm:text-4xl">
            멋지게 완주했어요!
          </h2>
          <p className="mt-2 text-sm font-bold text-[#475569] sm:text-base">
            {finishState.summary}
          </p>

          {/* 점수 + 획득 코인 */}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border-[3px] border-[#1e293b] bg-[#E0F2FE] p-4 shadow-[0_4px_0_#1e293b]">
              <p className="text-xs font-extrabold text-[#0369A1]">획득 점수</p>
              <p className="font-hud game-text-3d-sm mt-1 text-3xl tabular-nums text-white sm:text-4xl">
                {finishState.score}
              </p>
            </div>
            <div className="rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] p-4 shadow-[0_4px_0_#1e293b]">
              <p className="text-xs font-extrabold text-[#B45309]">보상 코인</p>
              <p className="animate-pop-in font-hud game-text-3d-sm mt-1 inline-flex items-center justify-center gap-1.5 text-2xl tabular-nums text-[#FACC15] sm:text-3xl">
                <CoinSvg size={22} />
                <span>+{finishState.earnedCoins}</span>
              </p>
              {finishState.newRecordBonusCoins > 0 && (
                <p className="mt-1 inline-flex items-center rounded-full border-2 border-[#1e293b] bg-white px-2.5 py-0.5 text-[11px] font-black text-[#D97706]">
                  신기록 보너스 +{finishState.newRecordBonusCoins}!
                </p>
              )}
            </div>
          </div>

          <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border-2 border-[#1e293b] bg-[#F0F9FF] px-4 py-1 text-xs font-extrabold tabular-nums text-[#1e293b] sm:text-sm">
            <CoinSvg size={16} />
            <span>{student.name}의 보유 코인: {getStudentCoins(student)} 코인</span>
          </p>

          {/* 액션 버튼 */}
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => handleStartGame(finishState.gameId)}
              className="toy-btn inline-flex min-h-[54px] flex-1 items-center justify-center gap-1.5 rounded-[20px] border-[3px] border-[#1e293b] bg-[#22C55E] px-4 py-2.5 text-sm font-black text-white hover:bg-[#16A34A]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>다시 하기</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFinishState(null);
                setDifficultyPicked(false);
                setActiveGameId(null);
              }}
              className="toy-btn inline-flex min-h-[54px] flex-1 items-center justify-center gap-1.5 rounded-[20px] border-[3px] border-[#1e293b] bg-[#FACC15] px-4 py-2.5 text-sm font-black text-[#1e293b] hover:bg-[#FDE047]"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              <span>다른 게임</span>
            </button>
            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="toy-btn inline-flex min-h-[54px] flex-1 items-center justify-center gap-1.5 rounded-[20px] border-[3px] border-[#1e293b] bg-[#38BDF8] px-4 py-2.5 text-sm font-black text-white hover:bg-[#0EA5E9]"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>상점 가기</span>
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // 2-A) 게임 진입 직후 난이도 선택 화면 (쉬움 / 중간 / 어려움 + 중간·어려움 하단 코인 안내)
  if (activeGameId && !difficultyPicked) {
    return (
      <div className="toy-sky-bg fixed inset-0 z-50 flex flex-col overflow-y-auto px-4 py-4 select-none sm:px-6 sm:py-5">
        {/* 상단 뒤로가기 바 */}
        <div className="mx-auto flex w-full max-w-4xl shrink-0 items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              exitActiveGame();
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#FACC15] px-4 text-sm font-bold text-[#1e293b] sm:h-12 sm:px-5 sm:text-base"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>다른 게임</span>
          </button>

          <span className="toy-block-hud font-hud inline-flex h-11 items-center gap-1.5 bg-white px-4 text-sm text-[#D97706] sm:h-12 sm:text-base">
            <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
            <span>최고 {highScores[activeGameId] ?? 0}점</span>
          </span>
        </div>

        {/* 중앙 게임 일러스트 + 3단계 난이도 선택 장난감 블록 */}
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-5 py-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="solo-icon-boing drop-shadow-[0_6px_0_rgba(30,41,59,0.3)]">
              <SoloGameIconSvg
                id={activeGameId}
                className="h-[clamp(112px,20dvh,164px)] w-[clamp(134px,24dvh,196px)]"
              />
            </div>
            <h2
              className="toy-block-title leading-snug text-white"
              style={{ fontSize: 'clamp(28px, 4.2vw, 46px)' }}
            >
              {activeMeta?.title}
            </h2>
            <p className="rounded-full border-[3px] border-[#1e293b] bg-white/95 px-5 py-1.5 text-sm font-extrabold text-[#1e293b] shadow-[0_4px_0_#1e293b] sm:text-base">
              난이도를 골라 주세요!
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5">
            {(
              [
                {
                  id: 'easy',
                  label: '쉬움',
                  coinNote: null,
                  gradient: 'from-[#86EFAC] to-[#22C55E]',
                },
                {
                  id: 'normal',
                  label: '중간',
                  coinNote: '코인 1.3배 보너스!',
                  gradient: 'from-[#FDE047] to-[#F59E0B]',
                },
                {
                  id: 'hard',
                  label: '어려움',
                  coinNote: '코인 1.7배 보너스!',
                  gradient: 'from-[#FDA4AF] to-[#E11D48]',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleStartGame(activeGameId, opt.id)}
                className={`toy-block flex min-h-[104px] flex-col items-center justify-center gap-1.5 bg-gradient-to-b px-4 py-5 sm:min-h-[164px] ${opt.gradient}`}
              >
                <span
                  className="font-jua leading-none text-white"
                  style={{
                    fontSize: 'clamp(30px, 3.6vw, 44px)',
                    paintOrder: 'stroke fill',
                    WebkitTextStroke: '5px #1e293b',
                    textShadow: '0 4px 0 #1e293b',
                  }}
                >
                  {opt.label}
                </span>
                {opt.coinNote && (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/95 px-3 py-0.5 text-xs font-extrabold text-[#B45309] shadow-[0_2px_0_#1e293b] sm:text-sm">
                    <CoinSvg size={14} />
                    <span>{opt.coinNote}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2-B) 실제 3D 미니게임 플레이 화면 (하늘 도트 Toy Block 풀-뷰포트 오버레이 + 전체화면 토글)
  if (activeGameId) {
    return (
      <div
        ref={stageOverlayRef}
        className="toy-sky-bg fixed inset-0 z-50 flex flex-col gap-2 overflow-hidden p-2 sm:p-3"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[20px] border-[3px] border-[#1e293b] bg-white/95 px-3.5 py-2 shadow-[0_4px_0_#1e293b]">
          <div className="flex items-center gap-2">
            <span className="font-hud rounded-xl border-2 border-[#1e293b] bg-[#38BDF8] px-2.5 py-0.5 text-xs text-white">
              {activeMeta?.code}
            </span>
            <h2 className="text-base font-extrabold text-[#1e293b] sm:text-lg">
              {activeMeta?.title}
            </h2>
            <span
              className={`rounded-full border-2 border-[#1e293b] px-2.5 py-0.5 text-xs font-extrabold ${
                difficulty === 'hard'
                  ? 'bg-[#FB7185] text-white'
                  : difficulty === 'normal'
                    ? 'bg-[#FACC15] text-[#1e293b]'
                    : 'bg-[#86EFAC] text-[#1e293b]'
              }`}
            >
              {getDifficultyTuning(difficulty).label}
            </span>
            <span className="hidden text-xs font-extrabold text-[#475569] sm:inline">
              · {student.name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {typeof document !== 'undefined' &&
              typeof document.documentElement.requestFullscreen === 'function' && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="toy-block-hud inline-flex min-h-[38px] items-center gap-1.5 bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0369A1] hover:bg-[#BAE6FD]"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isFullscreen ? '창 크기' : '전체화면'}</span>
                </button>
              )}

            <button
              type="button"
              onClick={exitActiveGame}
              className="toy-block-hud inline-flex min-h-[38px] items-center gap-1 bg-[#FACC15] px-3.5 py-1 text-xs font-bold text-[#1e293b] hover:bg-[#FDE047]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>나가기</span>
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <Suspense
            fallback={
              <div className="toy-sky-bg flex flex-1 flex-col items-center justify-center gap-3 p-6">
                <RefreshCw className="h-12 w-12 animate-spin text-white drop-shadow-[0_4px_0_#1e293b]" aria-hidden="true" />
                <p className="toy-block-title text-2xl text-white sm:text-3xl">
                  3D 게임 무대를 준비하는 중...
                </p>
              </div>
            }
          >
            {activeGameId === 'runner' && (
              <SoloRunner3D
                key={`runner-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'whack' && (
              <SoloWhack3D
                key={`whack-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'catch' && (
              <SoloCatch3D
                key={`catch-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'stack' && (
              <SoloStack3D
                key={`stack-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'memory' && (
              <SoloMemory3D
                key={`memory-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'meteor' && (
              <SoloMeteor3D
                key={`meteor-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'bumper' && (
              <SoloBumper3D
                key={`bumper-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'slide' && (
              <SoloSlide3D
                key={`slide-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'claw' && (
              <SoloClaw3D
                key={`claw-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'coaster' && (
              <SoloCoaster3D
                key={`coaster-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'mole' && (
              <SoloMole3D
                key={`mole-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'fruit' && (
              <SoloFruit3D
                key={`fruit-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
            {activeGameId === 'froggy' && (
              <SoloFroggy3D
                key={`froggy-${difficulty}-${playKey}`}
                student={student}
                muted={muted}
                difficulty={difficulty}
                onFinish={(res) => handleFinishGame(res, playKey)}
              />
            )}
          </Suspense>
        </div>
      </div>
    );
  }

  // 3) 13종 3D 게임 팩 선택 화면 (태블릿 4열 + 폰 2열 스크롤 가능 장난감 블록 그리드)
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-auto pr-0.5 pb-4">
      <div className="grid grid-cols-2 auto-rows-[minmax(178px,215px)] gap-3 md:grid-cols-4 md:auto-rows-[minmax(200px,240px)] md:gap-4">
        {SOLO_GAMES.map((game) => {
          const best = highScores[game.id] ?? 0;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => handleOpenGameDifficulty(game.id)}
              className={`toy-block flex h-full min-h-0 flex-col items-center justify-between bg-gradient-to-b p-2.5 sm:p-3.5 ${game.blockGradient}`}
            >
              {/* 1) 우측 상단 뱃지: 난이도 별점 + 최고 점수 알약 */}
              <div className="relative z-10 flex w-full items-center justify-between gap-1">
                <span
                  className="inline-flex items-center gap-0.5 rounded-full border-2 border-[#1e293b] bg-white/95 px-2 py-0.5 shadow-[0_2px_0_#1e293b]"
                  aria-label={`난이도 별 ${game.stars}개`}
                >
                  {Array.from({ length: game.stars }).map((_, idx) => (
                    <Star
                      key={idx}
                      className="h-3.5 w-3.5 fill-[#FACC15] text-[#1e293b]"
                      aria-hidden="true"
                    />
                  ))}
                </span>

                <span className="font-hud inline-flex items-center gap-1 rounded-full border-2 border-[#1e293b] bg-white/95 px-2.5 py-0.5 text-xs text-[#D97706] shadow-[0_2px_0_#1e293b] sm:text-sm">
                  <Trophy className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                  <span>{best}</span>
                </span>
              </div>

              {/* 2) 중앙 대형 통통 튀는 애니메이션 비주얼 + 원형 후광 */}
              <div className="relative flex min-h-0 flex-1 w-full items-center justify-center overflow-visible">
                <div
                  className="pointer-events-none absolute h-32 w-32 rounded-full sm:h-40 sm:w-40"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.24) 56%, transparent 74%)',
                  }}
                  aria-hidden="true"
                />
                <div className="solo-icon-boing relative z-10 drop-shadow-[0_5px_0_rgba(30,41,59,0.32)]">
                  <SoloGameIconSvg id={game.id} />
                </div>
              </div>

              {/* 3) 하단 굵은 순백색 게임 제목 */}
              <span
                className="font-jua relative z-10 w-full truncate text-center leading-tight text-white"
                style={{
                  fontSize: 'clamp(20px, 2vw, 26px)',
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '4px #1e293b',
                  textShadow: '0 3px 0 #1e293b',
                }}
              >
                {game.title}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
