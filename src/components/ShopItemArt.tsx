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
    return (
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <div
          className="relative h-10 w-10 rounded-full border-2 border-dashed border-[var(--border)] bg-[var(--bg)]"
          style={{ marginTop: itemId === 'hat-glasses' ? 0 : 12 }}
        >
          <HatLayerSvg hatId={itemId} size={46} />
        </div>
      </div>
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
          size={68}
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
          size={68}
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
