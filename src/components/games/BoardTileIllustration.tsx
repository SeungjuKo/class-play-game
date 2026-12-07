import type { BoardTile } from '../../domain/types';

interface BoardTileIllustrationProps {
  tile: BoardTile;
  size?: number;
}

/**
 * 보물섬 보드게임 12칸 전용 커스텀 페이퍼북 SVG 일러스트.
 * 모든 칸이 각자 고유한 그림 + 통통 튀는 CSS 애니메이션으로 살아 움직인다.
 */
export function BoardTileIllustration({
  tile,
  size = 64,
}: BoardTileIllustrationProps) {
  const delayStyle = { animationDelay: `${(tile.index % 4) * 220}ms` };

  // 0: 출발 — 파도 위 흔들리는 돛단배
  if (tile.kind === 'start') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-wave-rock" style={delayStyle}>
          {/* 돛대 */}
          <line x1="31" y1="10" x2="31" y2="42" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
          {/* 큰 돛 */}
          <path d="M31 12 L50 36 L31 36 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          {/* 작은 앞돛 */}
          <path d="M29 18 L16 36 L29 36 Z" fill="#FBEAE5" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          {/* 깃발 */}
          <path d="M31 10 L41 13.5 L31 17 Z" fill="#D94826" stroke="#18181B" strokeWidth="1.6" strokeLinejoin="round" />
          {/* 배 선체 */}
          <path d="M12 40 L52 40 L46 50 L18 50 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="16" y1="45" x2="48" y2="45" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </g>
        {/* 출렁이는 파도 */}
        <path
          d="M6 54 Q14 49 22 54 T38 54 T58 54"
          fill="none"
          stroke="#2563EB"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 2, 8: 점프 +1 — 탱글탱글 튕기는 스프링/트램펄린 + 위 화살표
  if (tile.kind === 'bonus') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-spring-boing" style={delayStyle}>
          {/* 위 화살표 */}
          <path
            d="M32 6 L43 18 L36 18 L36 27 L28 27 L28 18 L21 18 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          {/* 트램펄린 상판 */}
          <rect
            x="13"
            y="30"
            width="38"
            height="8"
            rx="3"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="2.2"
          />
          <line x1="19" y1="34" x2="45" y2="34" stroke="#D94826" strokeWidth="2.2" strokeLinecap="round" />
          {/* 코일 스프링 */}
          <path
            d="M22 38 L42 43 L22 48 L42 53"
            fill="none"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        {/* 바닥 받침 */}
        <line x1="14" y1="56" x2="50" y2="56" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }

  // 4, 9: 다같이 만세! — 신나게 흔들리는 응원 깃발 + 폭죽 나팔
  if (tile.kind === 'cheer') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-tile-bounce" style={delayStyle}>
          {/* 왼쪽 깃발 */}
          <line x1="18" y1="18" x2="18" y2="54" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M18 19 L34 25 L18 32 Z" fill="#D94826" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          {/* 오른쪽 폭죽 나팔 */}
          <path d="M48 48 L36 32 L52 24 Z" fill="#F59E0B" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="40" y1="31" x2="49" y2="38" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          {/* 반짝이 기하 조각 */}
          <circle cx="38" cy="15" r="3" fill="#D94826" stroke="#18181B" strokeWidth="1.4" />
          <polygon points="50,10 54,18 46,18" fill="#2563EB" stroke="#18181B" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="27" y="9" width="6" height="6" fill="#059669" stroke="#18181B" strokeWidth="1.4" />
        </g>
      </svg>
    );
  }

  // 6, 10: 보물 +20점 — 뚜껑이 들썩들썩 열리며 황금 동전이 반짝이는 보물 상자
  if (tile.kind === 'treasure') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-chest-wiggle" style={delayStyle}>
          {/* 반짝이는 황금 동전들 */}
          <circle cx="24" cy="24" r="5" fill="#FACC15" stroke="#18181B" strokeWidth="1.8" />
          <circle cx="33" cy="20" r="5.5" fill="#FACC15" stroke="#18181B" strokeWidth="1.8" />
          <circle cx="42" cy="24" r="5" fill="#FACC15" stroke="#18181B" strokeWidth="1.8" />
          {/* 살짝 열린 뚜껑 */}
          <path
            d="M12 29 C12 18 52 18 52 29 Z"
            fill="#B45309"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* 상자 몸통 */}
          <rect
            x="11"
            y="30"
            width="42"
            height="23"
            rx="3"
            fill="#D97706"
            stroke="#18181B"
            strokeWidth="2.2"
          />
          {/* 황금 띠 & 자물쇠 */}
          <rect x="11" y="34" width="42" height="4" fill="#FACC15" stroke="#18181B" strokeWidth="1.6" />
          <rect x="27" y="31" width="10" height="11" rx="2" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          <circle cx="32" cy="36.5" r="2" fill="#D94826" />
          {/* 상단 반짝 별 */}
          <path d="M32 6 L34 11 L39 12 L34 14 L32 18 L30 14 L25 12 L30 11 Z" fill="#D94826" />
        </g>
      </svg>
    );
  }

  // 11: 도착 — 황금 보물섬 + 왕관 깃발
  if (tile.kind === 'goal') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-tile-bounce" style={delayStyle}>
          {/* 황금 왕관 */}
          <path
            d="M16 32 L19 16 L28 24 L32 12 L36 24 L45 16 L48 32 Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="16" y="32" width="32" height="6" rx="2" fill="#D94826" stroke="#18181B" strokeWidth="2" />
          <circle cx="32" cy="11" r="2.6" fill="#D94826" stroke="#18181B" strokeWidth="1.4" />
          <circle cx="19" cy="15" r="2.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.4" />
          <circle cx="45" cy="15" r="2.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.4" />
        </g>
        {/* 보물섬 모래 언덕 */}
        <path
          d="M8 54 C14 42 50 42 56 54 Z"
          fill="#FDE68A"
          stroke="#18181B"
          strokeWidth="2.2"
        />
      </svg>
    );
  }

  // 일반 칸 4종 — 라벨/인덱스별 고유 일러스트
  // 1: 모래사장 — 모래성 + 불가사리
  if (tile.index === 1 || tile.label.includes('모래')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-tile-bounce" style={delayStyle}>
          {/* 모래성 본체 */}
          <rect x="16" y="28" width="32" height="22" fill="#FDE68A" stroke="#18181B" strokeWidth="2.2" />
          {/* 성벽 톱니 */}
          <rect x="15" y="22" width="8" height="8" fill="#FDE68A" stroke="#18181B" strokeWidth="2" />
          <rect x="28" y="20" width="8" height="10" fill="#FDE68A" stroke="#18181B" strokeWidth="2" />
          <rect x="41" y="22" width="8" height="8" fill="#FDE68A" stroke="#18181B" strokeWidth="2" />
          {/* 작은 깃발 */}
          <line x1="32" y1="10" x2="32" y2="20" stroke="#18181B" strokeWidth="2" />
          <polygon points="32,10 42,14 32,17" fill="#D94826" stroke="#18181B" strokeWidth="1.5" strokeLinejoin="round" />
          {/* 아치 문 */}
          <path d="M27 50 V40 A5 5 0 0 1 37 40 V50 Z" fill="#B45309" stroke="#18181B" strokeWidth="2" />
          {/* 귀여운 불가사리 */}
          <polygon
            points="51,42 53,46 58,47 54,50 55,54 51,52 47,54 48,50 44,47 49,46"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
        <line x1="8" y1="53" x2="56" y2="53" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // 3: 야자수 숲 — 바람에 살랑살랑 흔들리는 야자수 + 코코넛
  if (tile.index === 3 || tile.label.includes('야자수')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-palm-sway" style={delayStyle}>
          {/* 휘어진 야자수 줄기 */}
          <path
            d="M32 52 Q28 38 34 24"
            fill="none"
            stroke="#92400E"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M32 52 Q28 38 34 24"
            fill="none"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* 야자수 잎 4장 */}
          <path d="M34 24 Q20 14 11 24 Q22 24 34 24 Z" fill="#16A34A" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M34 24 Q24 8 36 8 Q36 16 34 24 Z" fill="#22C55E" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M34 24 Q48 12 55 24 Q44 24 34 24 Z" fill="#16A34A" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M34 24 Q44 26 50 36 Q40 32 34 24 Z" fill="#22C55E" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
          {/* 코코넛 2개 */}
          <circle cx="31" cy="27" r="3.6" fill="#78350F" stroke="#18181B" strokeWidth="1.6" />
          <circle cx="37" cy="28" r="3.6" fill="#78350F" stroke="#18181B" strokeWidth="1.6" />
        </g>
        {/* 모래 바닥 */}
        <path d="M14 54 Q32 48 50 54" fill="#FDE68A" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // 5: 조개 해변 — 입을 열었다 닫았다 하며 진주가 반짝이는 조개
  if (tile.index === 5 || tile.label.includes('조개')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-shell-chomp" style={delayStyle}>
          {/* 윗 조개 껍데기 */}
          <path
            d="M12 36 C12 16 52 16 52 36 Z"
            fill="#FBEAE5"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="32" y1="19" x2="32" y2="35" stroke="#18181B" strokeWidth="1.6" />
          <line x1="22" y1="22" x2="26" y2="35" stroke="#18181B" strokeWidth="1.6" />
          <line x1="42" y1="22" x2="38" y2="35" stroke="#18181B" strokeWidth="1.6" />
          {/* 반짝이는 진주 */}
          <circle cx="32" cy="39" r="7" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="29.5" cy="36.5" r="2" fill="#D94826" />
          {/* 아랫 조개 껍데기 */}
          <path
            d="M14 42 C18 54 46 54 50 42 Z"
            fill="#EFECE4"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  // 7: 무지개 다리 — 아치형 무지개 다리 + 둥둥 떠가는 구름
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <g className="animate-rainbow-float" style={delayStyle}>
        {/* 아치형 무지개 3줄 */}
        <path
          d="M10 46 A22 22 0 0 1 54 46"
          fill="none"
          stroke="#D94826"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M16 46 A16 16 0 0 1 48 46"
          fill="none"
          stroke="#FACC15"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M22 46 A10 10 0 0 1 42 46"
          fill="none"
          stroke="#2563EB"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        {/* 왼쪽 구름 */}
        <path
          d="M8 48 C6 48 5 45 7 43 C7 40 11 39 13 41 C16 39 20 41 20 44 C22 45 21 48 18 48 Z"
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* 오른쪽 구름 */}
        <path
          d="M44 48 C42 48 41 45 43 43 C43 40 47 39 49 41 C52 39 56 41 56 44 C58 45 57 48 54 48 Z"
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
