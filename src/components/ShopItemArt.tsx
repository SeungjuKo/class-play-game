/**
 * 우리반 아바타 상점 39종 커스텀 페이퍼북 SVG 일러스트 모음
 * - CoinSvg: 황금 코인 아이콘
 * - HatLayerSvg: 큰 얼굴 위에 올라가는 모자/머리장식 8종
 * - OutfitBodySvg: 상의 8종 + 하의 7종 + 오른손 8종 + 왼손 7종 통합 움직이는 몸통
 * - ShopItemPreviewSvg: 상점 진열대 카드용 64x64 미리보기 일러스트 (39종 전원 개별 그림)
 */

export function CoinSvg({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="inline-block shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        fill="#FACC15"
        stroke="#18181B"
        strokeWidth="2"
      />
      <circle
        cx="12"
        cy="12"
        r="6.5"
        fill="none"
        stroke="#B45309"
        strokeWidth="1.5"
      />
      <text
        x="12"
        y="16"
        textAnchor="middle"
        fill="#78350F"
        fontSize="11"
        fontWeight="900"
      >
        C
      </text>
    </svg>
  );
}

/**
 * 큰 대두 얼굴 위에 얹히는 모자·머리장식 8종 SVG
 */
export function HatLayerSvg({
  hatId,
  size,
}: {
  hatId: string;
  size: number;
}) {
  if (!hatId || hatId === 'hat-none') return null;

  if (hatId === 'hat-ribbon') {
    return (
      <svg
        viewBox="0 0 56 28"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 0.7),
          height: Math.round(size * 0.35),
          top: -Math.round(size * 0.16),
        }}
        aria-hidden="true"
      >
        <path d="M28 14 L7 4 C3 9 3 19 7 24 Z" fill="#EC4899" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M28 14 L49 4 C53 9 53 19 49 24 Z" fill="#EC4899" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="28" cy="14" r="5.2" fill="#FBCFE8" stroke="#18181B" strokeWidth="2.2" />
      </svg>
    );
  }

  if (hatId === 'hat-glasses') {
    return (
      <svg
        viewBox="0 0 64 26"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 0.74),
          height: Math.round(size * 0.3),
          top: Math.round(size * 0.31),
        }}
        aria-hidden="true"
      >
        <circle cx="18" cy="13" r="10" fill="#93C5FD" fillOpacity="0.28" stroke="#18181B" strokeWidth="2.8" />
        <circle cx="46" cy="13" r="10" fill="#93C5FD" fillOpacity="0.28" stroke="#18181B" strokeWidth="2.8" />
        <line x1="28" y1="13" x2="36" y2="13" stroke="#18181B" strokeWidth="2.8" />
      </svg>
    );
  }

  if (hatId === 'hat-cat') {
    return (
      <svg
        viewBox="0 0 64 30"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 0.9),
          height: Math.round(size * 0.42),
          top: -Math.round(size * 0.2),
        }}
        aria-hidden="true"
      >
        <polygon points="8,26 14,4 28,18" fill="#F97316" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="13,22 16,10 23,18" fill="#FED7AA" />
        <polygon points="56,26 50,4 36,18" fill="#F97316" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="51,22 48,10 41,18" fill="#FED7AA" />
      </svg>
    );
  }

  if (hatId === 'hat-dino') {
    return (
      <svg
        viewBox="0 0 72 34"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 0.96),
          height: Math.round(size * 0.45),
          top: -Math.round(size * 0.28),
        }}
        aria-hidden="true"
      >
        {/* 노란 등뿔 3개 */}
        <polygon points="22,14 27,3 32,14" fill="#FACC15" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="32,12 37,1 42,12" fill="#FACC15" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="42,14 47,4 52,14" fill="#FACC15" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        {/* 초록 공룡 후드 상단 */}
        <path d="M10 30 C12 12 60 12 62 30 Z" fill="#16A34A" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="25" cy="21" r="2.6" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.4" />
        <circle cx="47" cy="21" r="2.6" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.4" />
      </svg>
    );
  }

  if (hatId === 'hat-pirate') {
    return (
      <svg
        viewBox="0 0 76 38"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 1.02),
          height: Math.round(size * 0.5),
          top: -Math.round(size * 0.34),
        }}
        aria-hidden="true"
      >
        <path
          d="M6 30 C14 10 28 6 38 6 C48 6 62 10 70 30 Q38 38 6 30 Z"
          fill="#1E293B"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M12 28 Q38 34 64 28" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
        {/* 황금 해적 엠블럼 */}
        <circle cx="38" cy="19" r="5.5" fill="#F59E0B" stroke="#18181B" strokeWidth="1.6" />
        <line x1="31" y1="24" x2="45" y2="14" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        <line x1="31" y1="14" x2="45" y2="24" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (hatId === 'hat-astronaut-helmet') {
    return (
      <div
        className="pointer-events-none absolute z-20 rounded-full border-[3px] border-[#18181B]"
        style={{
          inset: -5,
          backgroundColor: 'rgba(56, 189, 248, 0.14)',
          boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.65)',
        }}
        aria-hidden="true"
      />
    );
  }

  if (hatId === 'hat-wizard') {
    return (
      <svg
        viewBox="0 0 68 44"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 0.94),
          height: Math.round(size * 0.58),
          top: -Math.round(size * 0.44),
        }}
        aria-hidden="true"
      >
        <path d="M34 3 L52 33 L16 33 Z" fill="#6D28D9" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
        <ellipse cx="34" cy="34" rx="30" ry="6.5" fill="#5B21B6" stroke="#18181B" strokeWidth="2.4" />
        <polygon
          points="34,12 36.2,17.5 42,18 37.5,21.5 38.8,27 34,24 29.2,27 30.5,21.5 26,18 31.8,17.5"
          fill="#FDE047"
          stroke="#18181B"
          strokeWidth="1.2"
        />
      </svg>
    );
  }

  if (hatId === 'hat-crown') {
    return (
      <svg
        viewBox="0 0 60 34"
        className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
        style={{
          width: Math.round(size * 0.74),
          height: Math.round(size * 0.42),
          top: -Math.round(size * 0.3),
        }}
        aria-hidden="true"
      >
        <path
          d="M6 27 L10 8 L21 19 L30 4 L39 19 L50 8 L54 27 Z"
          fill="#FACC15"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <rect x="6" y="25" width="48" height="5.5" rx="1.5" fill="#EF4444" stroke="#18181B" strokeWidth="2" />
        <circle cx="30" cy="4" r="2.6" fill="#EF4444" stroke="#18181B" strokeWidth="1.4" />
      </svg>
    );
  }

  return null;
}

/**
 * 오른손 소품 SVG (viewBox 기준 왼편 손 끝 x=11, y=27 부근에 장착)
 */
function RightHandPropGroup({ itemId }: { itemId: string }) {
  if (!itemId || itemId === 'rh-none') return null;

  if (itemId === 'rh-icecream') {
    return (
      <g transform="translate(-4, -2)">
        <polygon points="10,16 20,16 15,30" fill="#F59E0B" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="15" cy="12" r="6.5" fill="#FB7185" stroke="#18181B" strokeWidth="2" />
        <circle cx="15" cy="5.5" r="2.2" fill="#EF4444" stroke="#18181B" strokeWidth="1.2" />
      </g>
    );
  }

  if (itemId === 'rh-brush') {
    return (
      <g transform="translate(-8, -6) rotate(-18 14 20)">
        <rect x="11" y="14" width="5" height="18" rx="2" fill="#A855F7" stroke="#18181B" strokeWidth="1.8" />
        <path d="M9 14 C9 6 18 6 18 14 Z" fill="#38BDF8" stroke="#18181B" strokeWidth="1.8" />
        <circle cx="13.5" cy="9" r="2" fill="#FACC15" />
      </g>
    );
  }

  if (itemId === 'rh-wand') {
    return (
      <g transform="translate(-8, -10) rotate(-15 14 22)">
        <line x1="14" y1="12" x2="14" y2="34" stroke="#EC4899" strokeWidth="3.6" strokeLinecap="round" />
        <polygon
          points="14,1 16.5,7 23,7.5 18,11.5 19.5,18 14,14.5 8.5,18 10,11.5 5,7.5 11.5,7"
          fill="#FACC15"
          stroke="#18181B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (itemId === 'rh-sword-wood') {
    return (
      <g transform="translate(-8, -12) rotate(-20 14 24)">
        <path d="M11 3 L14 0 L17 3 L17 24 L11 24 Z" fill="#D97706" stroke="#18181B" strokeWidth="1.9" strokeLinejoin="round" />
        <rect x="7" y="23" width="14" height="4" rx="1" fill="#FDE68A" stroke="#18181B" strokeWidth="1.8" />
        <rect x="12" y="27" width="4" height="7" rx="1" fill="#78350F" stroke="#18181B" strokeWidth="1.6" />
      </g>
    );
  }

  if (itemId === 'rh-guitar') {
    return (
      <g transform="translate(-10, -8) rotate(-24 14 22)">
        <rect x="12" y="1" width="4" height="16" fill="#F8FAFC" stroke="#18181B" strokeWidth="1.6" />
        <path d="M7 18 C4 23 5 32 14 32 C23 32 24 23 21 18 L18 15 H10 Z" fill="#DC2626" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="14" cy="24" r="3" fill="#F8FAFC" stroke="#18181B" strokeWidth="1.4" />
      </g>
    );
  }

  if (itemId === 'rh-trophy') {
    return (
      <g transform="translate(-7, -8)">
        <path d="M8 8 H20 L18 20 C18 23 10 23 10 20 Z" fill="#F59E0B" stroke="#18181B" strokeWidth="1.9" strokeLinejoin="round" />
        <path d="M8 10 C4 10 4 17 9 17 M20 10 C24 10 24 17 19 17" fill="none" stroke="#18181B" strokeWidth="1.8" />
        <rect x="12" y="22" width="4" height="5" fill="#F59E0B" stroke="#18181B" strokeWidth="1.6" />
        <rect x="9" y="27" width="10" height="3.5" rx="1" fill="#18181B" />
      </g>
    );
  }

  if (itemId === 'rh-sword-gold') {
    return (
      <g transform="translate(-9, -14) rotate(-22 14 24)">
        <path d="M10.5 2 L14 -2 L17.5 2 L17.5 24 L10.5 24 Z" fill="#FACC15" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        <line x1="14" y1="2" x2="14" y2="22" stroke="#FFFFFF" strokeWidth="1.6" />
        <rect x="6" y="23" width="16" height="4.5" rx="1.5" fill="#38BDF8" stroke="#18181B" strokeWidth="1.8" />
        <rect x="12" y="27.5" width="4" height="7" rx="1" fill="#D94826" stroke="#18181B" strokeWidth="1.6" />
      </g>
    );
  }

  return null;
}

/**
 * 왼손 방패·소품 SVG (viewBox 기준 오른편 손 끝 x=89, y=27 부근에 장착)
 */
function LeftHandPropGroup({ itemId }: { itemId: string }) {
  if (!itemId || itemId === 'lh-none') return null;

  if (itemId === 'lh-balloon') {
    return (
      <g transform="translate(80, -14)">
        <line x1="12" y1="22" x2="10" y2="42" stroke="#18181B" strokeWidth="1.6" />
        <path
          d="M12 22 C4 16 2 8 7 5 C10 3 12 6 12 8 C12 6 14 3 17 5 C22 8 20 16 12 22 Z"
          fill="#F43F5E"
          stroke="#18181B"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (itemId === 'lh-bear') {
    return (
      <g transform="translate(79, 8)">
        <circle cx="6" cy="7" r="3.2" fill="#92400E" stroke="#18181B" strokeWidth="1.6" />
        <circle cx="16" cy="7" r="3.2" fill="#92400E" stroke="#18181B" strokeWidth="1.6" />
        <circle cx="11" cy="12" r="6.5" fill="#B45309" stroke="#18181B" strokeWidth="1.8" />
        <ellipse cx="11" cy="22" rx="6" ry="5.5" fill="#B45309" stroke="#18181B" strokeWidth="1.8" />
        <circle cx="9" cy="11.5" r="1.2" fill="#18181B" />
        <circle cx="13" cy="11.5" r="1.2" fill="#18181B" />
        <circle cx="11" cy="14" r="1.8" fill="#FDE68A" />
      </g>
    );
  }

  if (itemId === 'lh-book') {
    return (
      <g transform="translate(80, 10) rotate(12 10 12)">
        <rect x="3" y="4" width="16" height="20" rx="2" fill="#2563EB" stroke="#18181B" strokeWidth="2" />
        <line x1="6.5" y1="4" x2="6.5" y2="24" stroke="#FACC15" strokeWidth="2" />
        <polygon points="12.5,9 14,13 17,13.5 14.8,15.5 15.5,19 12.5,17 9.5,19 10.2,15.5 8,13.5 11,13" fill="#FACC15" />
      </g>
    );
  }

  if (itemId === 'lh-shield-wood') {
    return (
      <g transform="translate(78, 8)">
        <path
          d="M4 4 H22 V16 C22 23 13 28 13 28 C13 28 4 23 4 16 Z"
          fill="#A16207"
          stroke="#18181B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <line x1="13" y1="5" x2="13" y2="26" stroke="#E2E8F0" strokeWidth="2.5" />
        <circle cx="13" cy="14" r="3.2" fill="#E2E8F0" stroke="#18181B" strokeWidth="1.6" />
      </g>
    );
  }

  if (itemId === 'lh-bag') {
    return (
      <g transform="translate(79, 10)">
        <path d="M8 6 L16 6 L14 10 H10 Z" fill="#D97706" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M5 18 C5 11 19 11 19 18 C19 24 16 26 12 26 C8 26 5 24 5 18 Z" fill="#D97706" stroke="#18181B" strokeWidth="2" />
        <circle cx="12" cy="18" r="3.6" fill="#FDE047" stroke="#18181B" strokeWidth="1.4" />
      </g>
    );
  }

  if (itemId === 'lh-shield-star') {
    return (
      <g transform="translate(77, 7)">
        <path
          d="M4 4 H24 V17 C24 25 14 30 14 30 C14 30 4 25 4 17 Z"
          fill="#1D4ED8"
          stroke="#FDE047"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <polygon
          points="14,9 16,14 21,14.5 17,18 18.2,23 14,20.2 9.8,23 11,18 7,14.5 12,14"
          fill="#FDE047"
          stroke="#18181B"
          strokeWidth="1.2"
        />
      </g>
    );
  }

  return null;
}

/**
 * 상의 8종 + 하의 7종 + 오른손 8종 + 왼손 7종 통합 움직이는 몸통 SVG
 */
export function OutfitBodySvg({
  topId,
  bottomId,
  rightHandId,
  leftHandId,
  shirtColor,
  size,
  isCheering,
}: {
  topId: string;
  bottomId: string;
  rightHandId: string;
  leftHandId: string;
  shirtColor: string;
  size: number;
  isCheering: boolean;
}) {
  const width = Math.round(size * 0.88);
  const height = Math.round(size * 0.48);

  const leftArmClass = isCheering ? 'animate-arm-cheer-left' : 'animate-arm-wave-left';
  const rightArmClass = isCheering ? 'animate-arm-cheer-right' : 'animate-arm-wave-right';

  const topFill =
    topId === 'top-sport'
      ? '#EF4444'
      : topId === 'top-explorer'
        ? '#FDE68A'
        : topId === 'top-chef'
          ? '#FFFFFF'
          : topId === 'top-princess'
            ? '#F472B6'
            : topId === 'top-space'
              ? '#F1F5F9'
              : topId === 'top-wizard'
                ? '#5B21B6'
                : topId === 'top-knight'
                  ? '#64748B'
                  : shirtColor || '#3B82F6';

  const bottomFill =
    bottomId === 'bottom-jeans'
      ? '#1D4ED8'
      : bottomId === 'bottom-track'
        ? '#0F172A'
        : bottomId === 'bottom-overalls'
          ? '#2563EB'
          : bottomId === 'bottom-skirt'
            ? '#EC4899'
            : bottomId === 'bottom-space'
              ? '#CBD5E1'
              : bottomId === 'bottom-knight'
                ? '#475569'
                : '#334155';

  const shoeFill =
    bottomId === 'bottom-space'
      ? '#0284C7'
      : bottomId === 'bottom-knight'
        ? '#F59E0B'
        : bottomId === 'bottom-skirt'
          ? '#EC4899'
          : bottomId === 'bottom-track'
            ? '#22C55E'
            : '#18181B';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 100 58"
      className="pointer-events-none overflow-visible"
      aria-hidden="true"
    >
      {/* 왼편 팔(캐릭터의 오른손) + 오른손 소품 */}
      <g className={leftArmClass}>
        <path
          d="M27 12 C14 14 7 22 10 29 C13 34 22 30 28 24 Z"
          fill={topFill}
          stroke="#18181B"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="11" cy="27" r="4.5" fill="#FFE4C4" stroke="#18181B" strokeWidth="2.2" />
        <RightHandPropGroup itemId={rightHandId} />
      </g>

      {/* 오른편 팔(캐릭터의 왼손) + 왼손 방패·소품 */}
      <g className={rightArmClass}>
        <path
          d="M73 12 C86 14 93 22 90 29 C87 34 78 30 72 24 Z"
          fill={topFill}
          stroke="#18181B"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="89" cy="27" r="4.5" fill="#FFE4C4" stroke="#18181B" strokeWidth="2.2" />
        <LeftHandPropGroup itemId={leftHandId} />
      </g>

      {/* 하의 & 아장아장 다리 */}
      <g className="animate-leg-waddle-left">
        <rect x="32" y="36" width="13" height="14" rx="4" fill={bottomFill} stroke="#18181B" strokeWidth="2.6" />
        {bottomId === 'bottom-track' && <line x1="35" y1="38" x2="35" y2="48" stroke="#22C55E" strokeWidth="2" />}
        <ellipse cx="37" cy="51" rx="9" ry="4.8" fill={shoeFill} stroke="#18181B" strokeWidth="2.4" />
      </g>

      <g className="animate-leg-waddle-right">
        <rect x="55" y="36" width="13" height="14" rx="4" fill={bottomFill} stroke="#18181B" strokeWidth="2.6" />
        {bottomId === 'bottom-track' && <line x1="65" y1="38" x2="65" y2="48" stroke="#22C55E" strokeWidth="2" />}
        <ellipse cx="63" cy="51" rx="9" ry="4.8" fill={shoeFill} stroke="#18181B" strokeWidth="2.4" />
      </g>

      {/* 메인 상의 몸통 */}
      <path
        d={
          topId === 'top-princess' || topId === 'top-wizard'
            ? 'M28 8 C28 4 72 4 72 8 L82 40 C82 43 76 44 70 44 H30 C24 44 18 43 18 40 Z'
            : 'M27 8 C27 4 73 4 73 8 L77 36 C77 40 73 42 68 42 H32 C27 42 23 40 23 36 Z'
        }
        fill={topFill}
        stroke="#18181B"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />

      {/* 상의별 개성 디테일 */}
      {topId === 'top-hoodie' && (
        <>
          <path d="M40 9 Q50 17 60 9" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M37 26 H63 L66 36 H34 Z" fill="#FFFFFF" fillOpacity="0.28" stroke="#18181B" strokeWidth="2" />
        </>
      )}

      {topId === 'top-sport' && (
        <>
          <rect x="25" y="16" width="50" height="5" fill="#FACC15" />
          <rect x="24" y="24" width="52" height="5" fill="#38BDF8" />
          <circle cx="50" cy="21" r="4" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.6" />
        </>
      )}

      {topId === 'top-explorer' && (
        <>
          <line x1="35" y1="7" x2="35" y2="41" stroke="#B45309" strokeWidth="4.5" />
          <line x1="65" y1="7" x2="65" y2="41" stroke="#B45309" strokeWidth="4.5" />
          <rect x="42" y="21" width="16" height="11" rx="2" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
        </>
      )}

      {topId === 'top-chef' && (
        <>
          <polygon points="36,8 64,8 50,21" fill="#EF4444" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="44" cy="28" r="2.2" fill="#18181B" />
          <circle cx="56" cy="28" r="2.2" fill="#18181B" />
        </>
      )}

      {topId === 'top-princess' && (
        <>
          <path d="M24 34 Q50 42 76 34" fill="none" stroke="#FEF08A" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="50,15 52,20 57,20.5 53,23.5 54,28 50,25.5 46,28 47,23.5 43,20.5 48,20" fill="#FEF08A" stroke="#18181B" strokeWidth="1.2" />
        </>
      )}

      {topId === 'top-space' && (
        <>
          <rect x="37" y="15" width="26" height="12" rx="3" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="44" cy="21" r="2.8" fill="#EF4444" />
          <circle cx="52" cy="21" r="2.4" fill="#2563EB" />
          <line x1="25" y1="33" x2="75" y2="33" stroke="#2563EB" strokeWidth="4" />
        </>
      )}

      {topId === 'top-wizard' && (
        <>
          <line x1="50" y1="8" x2="50" y2="43" stroke="#FDE047" strokeWidth="3.5" />
          <circle cx="37" cy="22" r="2.5" fill="#FDE047" />
          <circle cx="63" cy="28" r="2.5" fill="#FDE047" />
        </>
      )}

      {topId === 'top-knight' && (
        <>
          <path d="M35 12 H65 L60 32 L50 37 L40 32 Z" fill="#94A3B8" stroke="#F59E0B" strokeWidth="2.4" strokeLinejoin="round" />
          <line x1="50" y1="14" x2="50" y2="34" stroke="#F59E0B" strokeWidth="2.5" />
          <line x1="40" y1="22" x2="60" y2="22" stroke="#F59E0B" strokeWidth="2.5" />
        </>
      )}

      {/* 하의 특수 오버레이 (치마 / 멜빵) */}
      {bottomId === 'bottom-skirt' && (
        <path
          d="M26 34 H74 L80 46 H20 Z"
          fill="#EC4899"
          stroke="#18181B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}

      {bottomId === 'bottom-overalls' && (
        <>
          <line x1="36" y1="10" x2="36" y2="36" stroke="#2563EB" strokeWidth="4.5" />
          <line x1="64" y1="10" x2="64" y2="36" stroke="#2563EB" strokeWidth="4.5" />
          <circle cx="36" cy="24" r="2.8" fill="#FACC15" stroke="#18181B" strokeWidth="1.4" />
          <circle cx="64" cy="24" r="2.8" fill="#FACC15" stroke="#18181B" strokeWidth="1.4" />
        </>
      )}
    </svg>
  );
}

/**
 * 상점 진열대 카드용 64x64 아이템 미리보기 일러스트 (39종 전원 대응)
 */
export function ShopItemPreviewSvg({
  itemId,
  shirtColor = '#3B82F6',
  size = 64,
}: {
  itemId: string;
  shirtColor?: string;
  size?: number;
}) {
  // 신규 25종 전용 고선명 SVG 일러스트 (전설·초희귀 아이템은 보석·광채·날개 디테일 포함)
  switch (itemId) {
    case 'hat-bunny':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <ellipse cx="22" cy="24" rx="7" ry="18" transform="rotate(-10 22 24)" fill="#F8FAFC" stroke="#1e293b" strokeWidth="2.8" />
          <ellipse cx="22" cy="25" rx="3.5" ry="11" transform="rotate(-10 22 25)" fill="#F9A8D4" />
          <ellipse cx="42" cy="24" rx="7" ry="18" transform="rotate(10 42 24)" fill="#F8FAFC" stroke="#1e293b" strokeWidth="2.8" />
          <ellipse cx="42" cy="25" rx="3.5" ry="11" transform="rotate(10 42 25)" fill="#F9A8D4" />
          <path d="M12 46 Q32 34 52 46" fill="none" stroke="#F472B6" strokeWidth="6" strokeLinecap="round" />
        </svg>
      );
    case 'hat-unicorn':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="32,6 24,38 40,38" fill="#FDE047" stroke="#1e293b" strokeWidth="2.8" strokeLinejoin="round" />
          <line x1="27" y1="26" x2="37" y2="23" stroke="#EC4899" strokeWidth="3" />
          <line x1="25" y1="33" x2="39" y2="30" stroke="#38BDF8" strokeWidth="3" />
          <circle cx="18" cy="40" r="8" fill="#F472B6" stroke="#1e293b" strokeWidth="2.6" />
          <circle cx="46" cy="40" r="8" fill="#A855F7" stroke="#1e293b" strokeWidth="2.6" />
          <path d="M14 48 Q32 36 50 48" fill="none" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'hat-angel':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <ellipse cx="32" cy="24" rx="22" ry="8" fill="none" stroke="#1e293b" strokeWidth="9" />
          <ellipse cx="32" cy="24" rx="22" ry="8" fill="none" stroke="#FDE047" strokeWidth="5" />
          <path d="M6 40 Q14 28 24 42 Q16 48 6 40 Z" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.5" />
          <path d="M58 40 Q50 28 40 42 Q48 48 58 40 Z" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.5" />
          <polygon points="32,36 34,42 40,42 35,46 37,52 32,48 27,52 29,46 24,42 30,42" fill="#FACC15" stroke="#1e293b" strokeWidth="1.8" />
        </svg>
      );
    case 'hat-dragon':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M14 34 L6 10 L24 26 Z" fill="#FACC15" stroke="#1e293b" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M50 34 L58 10 L40 26 Z" fill="#FACC15" stroke="#1e293b" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M12 48 C12 24 52 24 52 48 Z" fill="#DC2626" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="32,20 38,34 32,42 26,34" fill="#FACC15" stroke="#1e293b" strokeWidth="2.2" />
        </svg>
      );
    case 'hat-galaxy-crown':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M10 48 L14 20 L25 32 L32 10 L39 32 L50 20 L54 48 Z" fill="#38BDF8" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="32,22 37,32 32,40 27,32" fill="#F472B6" stroke="#1e293b" strokeWidth="2.2" />
          <circle cx="19" cy="38" r="3.5" fill="#FDE047" stroke="#1e293b" strokeWidth="1.8" />
          <circle cx="45" cy="38" r="3.5" fill="#FDE047" stroke="#1e293b" strokeWidth="1.8" />
          <rect x="10" y="45" width="44" height="7" rx="3" fill="#6366F1" stroke="#1e293b" strokeWidth="2.6" />
        </svg>
      );
    case 'top-ninja':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M16 14 L48 14 L56 32 L46 36 L44 54 L20 54 L18 36 L8 32 Z" fill="#1E293B" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
          <path d="M22 14 L32 34 L42 14" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
          <rect x="20" y="38" width="24" height="6" fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
        </svg>
      );
    case 'top-angel':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M4 26 Q14 10 26 26 L22 44 Q10 42 4 26 Z" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.5" />
          <path d="M60 26 Q50 10 38 26 L42 44 Q54 42 60 26 Z" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.5" />
          <rect x="20" y="16" width="24" height="36" rx="8" fill="#FEF9C3" stroke="#1e293b" strokeWidth="2.8" />
          <polygon points="32,24 35,31 42,31 36,35 38,42 32,38 26,42 28,35 22,31 29,31" fill="#FACC15" stroke="#1e293b" strokeWidth="1.8" />
        </svg>
      );
    case 'top-dragon':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M14 14 L50 14 L56 32 L46 36 L44 54 L20 54 L18 36 L8 32 Z" fill="#B91C1C" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="32,18 42,32 32,48 22,32" fill="#FACC15" stroke="#1e293b" strokeWidth="2.4" />
          <circle cx="32" cy="32" r="5" fill="#EF4444" stroke="#1e293b" strokeWidth="2" />
        </svg>
      );
    case 'top-galaxy':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M14 14 L50 14 L56 32 L46 36 L44 54 L20 54 L18 36 L8 32 Z" fill="#312E81" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="32" cy="34" rx="14" ry="6" transform="rotate(-20 32 34)" fill="none" stroke="#38BDF8" strokeWidth="3" />
          <circle cx="32" cy="34" r="5" fill="#F472B6" stroke="#1e293b" strokeWidth="2" />
          <circle cx="24" cy="22" r="2.2" fill="#FDE047" />
          <circle cx="42" cy="44" r="2.2" fill="#FDE047" />
        </svg>
      );
    case 'top-rainbow-hero':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M10 18 L54 18 L60 54 L4 54 Z" fill="#F43F5E" stroke="#1e293b" strokeWidth="2.8" strokeLinejoin="round" />
          <rect x="18" y="14" width="28" height="38" rx="8" fill="#FACC15" stroke="#1e293b" strokeWidth="2.8" />
          <rect x="18" y="24" width="28" height="8" fill="#38BDF8" />
          <rect x="18" y="32" width="28" height="8" fill="#4ADE80" />
          <polygon points="32,20 35,28 43,28 37,33 39,41 32,36 25,41 27,33 21,28 29,28" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2" />
        </svg>
      );
    case 'bottom-ninja':
    case 'bottom-roller':
    case 'bottom-angel':
    case 'bottom-dragon':
    case 'bottom-galaxy': {
      const palette: Record<string, { main: string; accent: string; boot: string }> = {
        'bottom-ninja': { main: '#1E293B', accent: '#FACC15', boot: '#0F172A' },
        'bottom-roller': { main: '#EC4899', accent: '#38BDF8', boot: '#F472B6' },
        'bottom-angel': { main: '#F8FAFC', accent: '#38BDF8', boot: '#FDE047' },
        'bottom-dragon': { main: '#DC2626', accent: '#FACC15', boot: '#991B1B' },
        'bottom-galaxy': { main: '#312E81', accent: '#38BDF8', boot: '#6366F1' },
      };
      const pal = palette[itemId];
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M16 12 H48 L50 44 H36 L32 28 L28 44 H14 Z" fill={pal.main} stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
          <rect x="13" y="42" width="16" height="12" rx="4" fill={pal.boot} stroke="#1e293b" strokeWidth="2.8" />
          <rect x="35" y="42" width="16" height="12" rx="4" fill={pal.boot} stroke="#1e293b" strokeWidth="2.8" />
          <line x1="16" y1="18" x2="48" y2="18" stroke={pal.accent} strokeWidth="4" />
          {itemId === 'bottom-roller' && (
            <>
              <circle cx="18" cy="56" r="3.5" fill="#38BDF8" stroke="#1e293b" strokeWidth="1.8" />
              <circle cx="26" cy="56" r="3.5" fill="#FACC15" stroke="#1e293b" strokeWidth="1.8" />
              <circle cx="40" cy="56" r="3.5" fill="#38BDF8" stroke="#1e293b" strokeWidth="1.8" />
              <circle cx="48" cy="56" r="3.5" fill="#FACC15" stroke="#1e293b" strokeWidth="1.8" />
            </>
          )}
        </svg>
      );
    }
    case 'rh-lollipop':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <line x1="32" y1="34" x2="32" y2="58" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
          <line x1="32" y1="34" x2="32" y2="58" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="24" r="16" fill="#F43F5E" stroke="#1e293b" strokeWidth="3" />
          <circle cx="32" cy="24" r="10" fill="#FACC15" />
          <circle cx="32" cy="24" r="5" fill="#38BDF8" />
        </svg>
      );
    case 'rh-hammer':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <rect x="28" y="28" width="8" height="28" rx="3" fill="#FACC15" stroke="#1e293b" strokeWidth="2.8" />
          <rect x="10" y="10" width="44" height="22" rx="8" fill="#EF4444" stroke="#1e293b" strokeWidth="3" />
          <rect x="10" y="10" width="9" height="22" rx="4" fill="#FACC15" stroke="#1e293b" strokeWidth="2.5" />
          <rect x="45" y="10" width="9" height="22" rx="4" fill="#FACC15" stroke="#1e293b" strokeWidth="2.5" />
        </svg>
      );
    case 'rh-lightsaber':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <line x1="16" y1="48" x2="48" y2="12" stroke="#38BDF8" strokeWidth="12" strokeLinecap="round" opacity="0.4" />
          <line x1="22" y1="42" x2="48" y2="12" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
          <line x1="22" y1="42" x2="48" y2="12" stroke="#0EA5E9" strokeWidth="3" strokeLinecap="round" />
          <line x1="12" y1="54" x2="24" y2="40" stroke="#1e293b" strokeWidth="9" strokeLinecap="round" />
          <circle cx="20" cy="44" r="2.5" fill="#EF4444" />
        </svg>
      );
    case 'rh-dragon-staff':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <line x1="22" y1="56" x2="42" y2="20" stroke="#92400E" strokeWidth="7" strokeLinecap="round" />
          <circle cx="44" cy="18" r="12" fill="#DC2626" stroke="#1e293b" strokeWidth="3" />
          <polygon points="44,8 48,18 44,28 40,18" fill="#FACC15" stroke="#1e293b" strokeWidth="1.8" />
        </svg>
      );
    case 'rh-galaxy-blade':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="52,8 46,28 28,44 20,36 36,18" fill="#6366F1" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="52,8 44,24 30,38 26,34 40,20" fill="#38BDF8" />
          <line x1="14" y1="30" x2="34" y2="50" stroke="#FACC15" strokeWidth="6" strokeLinecap="round" />
          <line x1="12" y1="52" x2="24" y2="40" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
        </svg>
      );
    case 'lh-donut':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="20" fill="#FDE68A" stroke="#1e293b" strokeWidth="3" />
          <circle cx="32" cy="32" r="16" fill="#F472B6" />
          <circle cx="32" cy="32" r="7" fill="#FFFFFF" stroke="#1e293b" strokeWidth="2.8" />
          <circle cx="24" cy="22" r="2.2" fill="#FACC15" />
          <circle cx="42" cy="26" r="2.2" fill="#38BDF8" />
          <circle cx="30" cy="44" r="2.2" fill="#4ADE80" />
        </svg>
      );
    case 'lh-cat-plush':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="16,28 18,12 30,22" fill="#FACC15" stroke="#1e293b" strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="48,28 46,12 34,22" fill="#FACC15" stroke="#1e293b" strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="32" cy="36" r="18" fill="#FACC15" stroke="#1e293b" strokeWidth="3" />
          <circle cx="25" cy="34" r="2.8" fill="#1e293b" />
          <circle cx="39" cy="34" r="2.8" fill="#1e293b" />
          <path d="M27 42 Q32 46 37 42" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'lh-crystal-orb':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="28" r="18" fill="#A855F7" stroke="#1e293b" strokeWidth="3" />
          <circle cx="26" cy="22" r="6" fill="#E9D5FF" opacity="0.8" />
          <rect x="20" y="44" width="24" height="10" rx="4" fill="#FACC15" stroke="#1e293b" strokeWidth="2.8" />
        </svg>
      );
    case 'lh-dragon-shield':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M12 12 H52 V32 C52 46 32 56 32 56 C32 56 12 46 12 32 Z" fill="#B91C1C" stroke="#1e293b" strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M18 18 H46 V31 C46 41 32 48 32 48 C32 48 18 41 18 31 Z" fill="none" stroke="#FACC15" strokeWidth="3" />
          <polygon points="32,20 39,32 32,42 25,32" fill="#FACC15" stroke="#1e293b" strokeWidth="2.2" />
        </svg>
      );
    case 'lh-phoenix-wing':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M8 18 Q32 4 56 18 L48 52 Q32 60 16 52 Z" fill="#F97316" stroke="#1e293b" strokeWidth="3.2" strokeLinejoin="round" />
          <polygon points="32,14 37,27 50,27 40,35 44,48 32,40 20,48 24,35 14,27 27,27" fill="#FEF08A" stroke="#1e293b" strokeWidth="2.2" />
        </svg>
      );
    default:
      break;
  }

  // 모자 슬롯 미리보기
  if (itemId.startsWith('hat-')) {
    if (itemId === 'hat-none') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="34" r="18" fill="#FFF6EC" stroke="#18181B" strokeWidth="2.4" />
          <circle cx="26" cy="34" r="2.2" fill="#18181B" />
          <circle cx="38" cy="34" r="2.2" fill="#18181B" />
          <path d="M27 41 Q32 45 37 41" fill="none" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    }
    const hatScale = Math.max(0.75, size / 64);
    return (
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <div
          className="relative h-10 w-10 rounded-full border-2 border-dashed border-[var(--border)] bg-[var(--bg)]"
          style={{
            marginTop: itemId === 'hat-glasses' ? 0 : Math.round(12 * hatScale),
            transform: `scale(${hatScale})`,
          }}
        >
          <HatLayerSvg hatId={itemId} size={46} />
        </div>
      </div>
    );
  }

  // 얼굴 꾸미기 악세사리(face-*) 20종 미리보기
  if (itemId.startsWith('face-')) {
    const faceColorMap: Record<string, { main: string; sub: string; kind: string }> = {
      'face-none': { main: '#CBD5E1', sub: '#F8FAFC', kind: 'none' },
      'face-heart-glasses': { main: '#EC4899', sub: '#FBCFE8', kind: 'glasses' },
      'face-star-glasses': { main: '#FACC15', sub: '#FEF08A', kind: 'glasses' },
      'face-round-glasses': { main: '#D97706', sub: '#BAE6FD', kind: 'glasses' },
      'face-cat-glasses': { main: '#A855F7', sub: '#E9D5FF', kind: 'glasses' },
      'face-sun-glasses': { main: '#0EA5E9', sub: '#1E293B', kind: 'glasses' },
      'face-monocle': { main: '#F59E0B', sub: '#BAE6FD', kind: 'monocle' },
      'face-butterfly-mask': { main: '#A855F7', sub: '#F472B6', kind: 'mask' },
      'face-bandaid': { main: '#FB7185', sub: '#FFFFFF', kind: 'bandaid' },
      'face-cat-whiskers': { main: '#1E293B', sub: '#FB7185', kind: 'whiskers' },
      'face-bunny-nose': { main: '#F472B6', sub: '#FFFFFF', kind: 'whiskers' },
      'face-blush-peach': { main: '#FDA4AF', sub: '#FFE4E6', kind: 'cheek' },
      'face-blush-heart': { main: '#EC4899', sub: '#FBCFE8', kind: 'cheek' },
      'face-blush-star': { main: '#FACC15', sub: '#FEF08A', kind: 'star' },
      'face-freckles': { main: '#D97706', sub: '#FDE68A', kind: 'freckles' },
      'face-flower-cheek': { main: '#F9A8D4', sub: '#FACC15', kind: 'cheek' },
      'face-rainbow-cheek': { main: '#38BDF8', sub: '#FACC15', kind: 'rainbow' },
      'face-pearl-drop': { main: '#FFFFFF', sub: '#38BDF8', kind: 'pearl' },
      'face-crystal-bindi': { main: '#EC4899', sub: '#FEF08A', kind: 'bindi' },
      'face-music-cheek': { main: '#8B5CF6', sub: '#F472B6', kind: 'star' },
      'face-angel-blush': { main: '#FFFFFF', sub: '#7DD3FC', kind: 'cheek' },
    };
    const info = faceColorMap[itemId] ?? { main: '#F472B6', sub: '#FEF08A', kind: 'cheek' };
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="34" r="20" fill="#FFF6EC" stroke="#1E293B" strokeWidth="2.8" />
        <circle cx="24" cy="32" r="2.3" fill="#1E293B" />
        <circle cx="40" cy="32" r="2.3" fill="#1E293B" />
        <path d="M27 42 Q32 46 37 42" fill="none" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
        {info.kind === 'glasses' && (
          <>
            <circle cx="23" cy="32" r="7" fill={info.sub} fillOpacity="0.65" stroke={info.main} strokeWidth="3" />
            <circle cx="41" cy="32" r="7" fill={info.sub} fillOpacity="0.65" stroke={info.main} strokeWidth="3" />
            <line x1="30" y1="32" x2="34" y2="32" stroke={info.main} strokeWidth="3" />
          </>
        )}
        {info.kind === 'monocle' && (
          <>
            <circle cx="41" cy="32" r="7.5" fill={info.sub} fillOpacity="0.6" stroke={info.main} strokeWidth="3" />
            <line x1="48" y1="36" x2="48" y2="52" stroke={info.main} strokeWidth="2.4" />
          </>
        )}
        {info.kind === 'mask' && (
          <path d="M13 30 Q22 20 32 29 Q42 20 51 30 Q43 40 32 34 Q21 40 13 30 Z" fill={info.main} stroke="#1E293B" strokeWidth="2" />
        )}
        {info.kind === 'bandaid' && (
          <g transform="translate(32 36) rotate(8)">
            <rect x="-10" y="-3.5" width="20" height="7" rx="3" fill={info.main} stroke="#1E293B" strokeWidth="1.6" />
            <rect x="-3.5" y="-3" width="7" height="6" rx="1" fill={info.sub} />
          </g>
        )}
        {info.kind === 'whiskers' && (
          <>
            <circle cx="32" cy="36" r="3" fill={info.main} />
            <line x1="12" y1="35" x2="22" y2="37" stroke={info.main} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="12" y1="40" x2="22" y2="39" stroke={info.main} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="52" y1="35" x2="42" y2="37" stroke={info.main} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="52" y1="40" x2="42" y2="39" stroke={info.main} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {info.kind === 'freckles' && (
          <>
            <circle cx="19" cy="38" r="1.4" fill={info.main} />
            <circle cx="22" cy="40" r="1.4" fill={info.main} />
            <circle cx="42" cy="40" r="1.4" fill={info.main} />
            <circle cx="45" cy="38" r="1.4" fill={info.main} />
          </>
        )}
        {info.kind === 'rainbow' && (
          <>
            <rect x="15" y="36" width="8" height="2" fill="#FB7185" />
            <rect x="15" y="38" width="8" height="2" fill="#FACC15" />
            <rect x="15" y="40" width="8" height="2" fill="#38BDF8" />
            <rect x="41" y="36" width="8" height="2" fill="#FB7185" />
            <rect x="41" y="38" width="8" height="2" fill="#FACC15" />
            <rect x="41" y="40" width="8" height="2" fill="#38BDF8" />
          </>
        )}
        {info.kind === 'bindi' && (
          <polygon points="32,18 36,23 32,28 28,23" fill={info.main} stroke="#1E293B" strokeWidth="1.6" />
        )}
        {(info.kind === 'cheek' || info.kind === 'star' || info.kind === 'pearl') && (
          <>
            <circle cx="19" cy="38" r={info.kind === 'pearl' ? 2.8 : 4.2} fill={info.main} stroke="#1E293B" strokeWidth="1.3" />
            <circle cx="45" cy="38" r={info.kind === 'pearl' ? 2.8 : 4.2} fill={info.main} stroke="#1E293B" strokeWidth="1.3" />
          </>
        )}
      </svg>
    );
  }

  // 상의 슬롯 미리보기
  if (itemId.startsWith('top-')) {
    return (
      <div
        className="flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <OutfitBodySvg
          topId={itemId}
          bottomId="bottom-shorts"
          rightHandId="rh-none"
          leftHandId="lh-none"
          shirtColor={shirtColor}
          size={Math.round(size * 1.05)}
          isCheering={false}
        />
      </div>
    );
  }

  // 하의 슬롯 미리보기
  if (itemId.startsWith('bottom-')) {
    return (
      <div
        className="flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <OutfitBodySvg
          topId="top-hoodie"
          bottomId={itemId}
          rightHandId="rh-none"
          leftHandId="lh-none"
          shirtColor="#E2E8F0"
          size={Math.round(size * 1.05)}
          isCheering={false}
        />
      </div>
    );
  }

  // 오른손 소품 미리보기
  if (itemId.startsWith('rh-')) {
    if (itemId === 'rh-none') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="14" fill="#EFECE4" stroke="#18181B" strokeWidth="2.2" strokeDasharray="4 3" />
          <line x1="25" y1="32" x2="39" y2="32" stroke="#57534E" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg width={size} height={size} viewBox="-12 -14 48 56" aria-hidden="true">
        <RightHandPropGroup itemId={itemId} />
      </svg>
    );
  }

  // 왼손 방패·소품 미리보기
  if (itemId.startsWith('lh-')) {
    if (itemId === 'lh-none') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="14" fill="#EFECE4" stroke="#18181B" strokeWidth="2.2" strokeDasharray="4 3" />
          <line x1="25" y1="32" x2="39" y2="32" stroke="#57534E" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg width={size} height={size} viewBox="70 -14 48 58" aria-hidden="true">
        <LeftHandPropGroup itemId={itemId} />
      </svg>
    );
  }

  return null;
}
