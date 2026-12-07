import type { StudentId, StudentProfile } from '../domain/types';

export type AvatarCostume = 'none' | 'astronaut' | 'chef' | 'board' | 'jump';
export type AvatarMood = 'idle' | 'happy' | 'excited' | 'oops' | 'jumping';

interface StudentAvatarProps {
  student: StudentProfile;
  size?: number;
  costume?: AvatarCostume;
  mood?: AvatarMood;
  highlighted?: boolean;
  showName?: boolean;
  nameSize?: 'sm' | 'md' | 'lg';
  className?: string;
}

const IDLE_DELAY_BY_STUDENT: Record<StudentId, string> = {
  s1: '0ms',
  s2: '340ms',
  s3: '680ms',
};

const NEON_THEMES: Record<
  StudentId,
  { color: string; glow: string; border: string }
> = {
  s1: {
    color: '#00F0FF',
    glow: '#00C8FF',
    border: '#00C8FF',
  },
  s2: {
    color: '#39FF88',
    glow: '#00E676',
    border: '#00E676',
  },
  s3: {
    color: '#FF4DF0',
    glow: '#FF1FD6',
    border: '#FF1FD6',
  },
};

function getMoodAnimationClass(mood: AvatarMood): string {
  switch (mood) {
    case 'happy':
    case 'excited':
      return 'animate-celebrate-jump';
    case 'oops':
      return 'animate-head-shake';
    case 'jumping':
      return 'animate-jump-hop';
    case 'idle':
    default:
      return 'animate-cutout-bounce-sway';
  }
}

/**
 * 개성 만점 네온 사인 이름표 (대표님 명시 요청)
 * - s1: 일렉트릭 시안 / s2: 네온 민트·라임 / s3: 네온 핫핑크·마젠타
 * - 짙은 다크 네온 필(#12141C) 위 다중 text-shadow 발광 + 네온 테두리
 */
export function NeonNameTag({
  student,
  size = 'md',
  className = '',
}: {
  student: Pick<StudentProfile, 'id' | 'name'>;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const theme = NEON_THEMES[student.id] ?? NEON_THEMES.s1;
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px] tracking-tight'
      : size === 'lg'
        ? 'px-3.5 py-1 text-base tracking-wide'
        : 'px-2.5 py-0.5 text-xs sm:text-sm tracking-normal';

  return (
    <span
      className={`inline-flex max-w-full items-center justify-center truncate rounded bg-[#12141C] font-extrabold select-none ${sizeClass} ${className}`}
      style={{
        color: theme.color,
        border: `1.5px solid ${theme.border}`,
        textShadow: `0 0 4px ${theme.glow}, 0 0 10px ${theme.glow}`,
        boxShadow: `0 0 6px ${theme.glow}66, inset 0 0 6px ${theme.glow}28`,
      }}
    >
      {student.name}
    </span>
  );
}

/**
 * 학생 얼굴 누끼 스티커 캐릭터
 * - 동그라미 클리핑/프레임 없이 투명 PNG 누끼 얼굴 윤곽 그대로 크게 렌더링
 * - 다이컷 흰색 스티커 테두리 + 그림자 drop-shadow 적용
 * - costume(우주 헬멧, 요리사 모자 등) + hat(왕관, 고양이 귀, 안경, 마법사, 리본) 결합
 */
export function StudentAvatar({
  student,
  size = 76,
  costume = 'none',
  mood = 'idle',
  highlighted = false,
  showName = false,
  nameSize = 'md',
  className = '',
}: StudentAvatarProps) {
  const initial = student.name.trim().slice(0, 1) || '?';
  const moodClass = getMoodAnimationClass(mood);
  const idleDelay =
    mood === 'idle' ? IDLE_DELAY_BY_STUDENT[student.id] ?? '0ms' : undefined;
  const neonTheme = NEON_THEMES[student.id] ?? NEON_THEMES.s1;

  const stickerFilter = highlighted
    ? `drop-shadow(0 0 2.5px #FFFFFF) drop-shadow(0 0 2.5px #FFFFFF) drop-shadow(0 0 7px ${neonTheme.glow}99) drop-shadow(0 6px 8px rgba(24,24,27,0.26))`
    : 'drop-shadow(0 0 2.5px #FFFFFF) drop-shadow(0 0 2.5px #FFFFFF) drop-shadow(0 5px 8px rgba(24,24,27,0.24))';

  const avatarVisual = (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-visible select-none ${moodClass} ${
        showName ? '' : className
      }`}
      style={{
        width: size,
        height: size,
        ...(idleDelay ? { animationDelay: idleDelay } : {}),
      }}
      aria-label={`${student.name} 캐릭터`}
    >
      {/* 요리사 모자 코스튬 (케이크 쌓기 / 카페) */}
      {costume === 'chef' && (
        <svg
          viewBox="0 0 64 34"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.84),
            height: Math.round(size * 0.44),
            top: -Math.round(size * 0.34),
          }}
          aria-hidden="true"
        >
          <path
            d="M14 28V20C9 20 6 16 7 11.5C8 7.5 12 6 16 7.5C18 3.5 24 2 32 2C40 2 46 3.5 48 7.5C52 6 56 7.5 57 11.5C58 16 55 20 50 20V28Z"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect
            x="13"
            y="24"
            width="38"
            height="7"
            rx="2"
            fill="#F7F5F0"
            stroke="#18181B"
            strokeWidth="2.2"
          />
        </svg>
      )}

      {/* 학생 개인 꾸미기 코스튬 */}
      {student.hat === 'crown' && costume !== 'chef' && (
        <svg
          viewBox="0 0 56 32"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.68),
            height: Math.round(size * 0.38),
            top: -Math.round(size * 0.28),
          }}
          aria-hidden="true"
        >
          <path
            d="M6 26 L10 8 L20 18 L28 4 L36 18 L46 8 L50 26 Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect
            x="6"
            y="24"
            width="44"
            height="5"
            rx="1.5"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2"
          />
        </svg>
      )}

      {student.hat === 'cat' && costume !== 'chef' && (
        <svg
          viewBox="0 0 64 30"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.88),
            height: Math.round(size * 0.4),
            top: -Math.round(size * 0.2),
          }}
          aria-hidden="true"
        >
          <polygon
            points="8,26 14,4 28,18"
            fill="#18181B"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon points="13,22 16,10 23,18" fill="#FBEAE5" />
          <polygon
            points="56,26 50,4 36,18"
            fill="#18181B"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon points="51,22 48,10 41,18" fill="#FBEAE5" />
        </svg>
      )}

      {student.hat === 'wizard' && costume !== 'chef' && (
        <svg
          viewBox="0 0 64 40"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.88),
            height: Math.round(size * 0.54),
            top: -Math.round(size * 0.4),
          }}
          aria-hidden="true"
        >
          <path
            d="M32 3 L48 30 L16 30 Z"
            fill="#2563EB"
            stroke="#18181B"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <ellipse
            cx="32"
            cy="31"
            rx="27"
            ry="6"
            fill="#1D4ED8"
            stroke="#18181B"
            strokeWidth="2.4"
          />
          <polygon
            points="32,12 34,17 39,17.5 35,20.5 36.2,25 32,22.5 27.8,25 29,20.5 25,17.5 30,17"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="1.1"
          />
        </svg>
      )}

      {student.hat === 'ribbon' && costume !== 'chef' && (
        <svg
          viewBox="0 0 56 28"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.68),
            height: Math.round(size * 0.34),
            top: -Math.round(size * 0.16),
          }}
          aria-hidden="true"
        >
          <path
            d="M28 14 L8 4 C4 8 4 20 8 24 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M28 14 L48 4 C52 8 52 20 48 24 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="28" cy="14" r="5" fill="#FBEAE5" stroke="#18181B" strokeWidth="2.2" />
        </svg>
      )}

      {student.hat === 'glasses' && (
        <svg
          viewBox="0 0 64 26"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.72),
            height: Math.round(size * 0.3),
            top: Math.round(size * 0.28),
          }}
          aria-hidden="true"
        >
          <circle
            cx="18"
            cy="13"
            r="10"
            fill="#FFFFFF"
            fillOpacity="0.28"
            stroke="#18181B"
            strokeWidth="2.8"
          />
          <circle
            cx="46"
            cy="13"
            r="10"
            fill="#FFFFFF"
            fillOpacity="0.28"
            stroke="#18181B"
            strokeWidth="2.8"
          />
          <line x1="28" y1="13" x2="36" y2="13" stroke="#18181B" strokeWidth="2.8" />
        </svg>
      )}

      {/* 우주 헬멧 유리 돔 (우주 로켓 전용, 누끼 얼굴 위 투명 링) */}
      {costume === 'astronaut' && (
        <div
          className="pointer-events-none absolute z-10 rounded-full border-2"
          style={{
            inset: -3,
            borderColor: highlighted ? 'var(--accent)' : '#18181B',
            backgroundColor: 'rgba(255, 255, 255, 0.12)',
          }}
          aria-hidden="true"
        />
      )}

      {/* excited 반짝임 마크 */}
      {mood === 'excited' && (
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute -top-2.5 -right-2 z-20 h-5 w-5"
          aria-hidden="true"
        >
          <path
            d="M12 2 L14 9 L21 11 L14 13 L12 20 L10 13 L3 11 L10 9 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* 누끼 얼굴 이미지 또는 투명 배경 기본 SVG 실루엣 (동그라미 프레임 완전 제거!) */}
      <div
        className="relative flex h-full w-full items-center justify-center overflow-visible"
        style={{ filter: stickerFilter }}
      >
        {student.photoDataUrl ? (
          <img
            src={student.photoDataUrl}
            alt={`${student.name} 얼굴`}
            className="h-full w-full object-contain"
            draggable={false}
          />
        ) : (
          <svg
            viewBox="0 0 88 88"
            className="h-full w-full overflow-visible"
            role="img"
            aria-label={`${student.name} 기본 얼굴`}
          >
            {/* 목 & 어깨 실루엣 (배경 박스 없음!) */}
            <path
              d="M16 84 C19 62 30 56 44 56 C58 56 69 62 72 84 Z"
              fill={student.shirtColor || '#18181B'}
              stroke="#18181B"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* 귀 */}
            <circle cx="21" cy="36" r="5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
            <circle cx="67" cy="36" r="5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
            {/* 얼굴 윤곽 */}
            <circle
              cx="44"
              cy="35"
              r="22"
              fill="#FFFFFF"
              stroke="#18181B"
              strokeWidth="2.6"
            />
            {/* 머리카락 */}
            <path
              d="M23 31 C25 16 35 11 44 11 C54 11 63 17 65 31 C59 24 52 21 44 21 C36 21 29 24 23 31 Z"
              fill="#18181B"
            />
            {/* 표정 */}
            {mood === 'oops' ? (
              <>
                <path d="M33 33 L39 38 M39 33 L33 38" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M49 33 L55 38 M55 33 L49 38" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="44" cy="46" r="3.4" fill="none" stroke="#18181B" strokeWidth="2.2" />
              </>
            ) : mood === 'happy' || mood === 'excited' ? (
              <>
                <path d="M33 35 Q36.5 30 40 35" fill="none" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M48 35 Q51.5 30 55 35" fill="none" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M35 43 Q44 52 53 43" fill="none" stroke="#D94826" strokeWidth="2.6" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="36.5" cy="35" r="2.6" fill="#18181B" />
                <circle cx="51.5" cy="35" r="2.6" fill="#18181B" />
                <path
                  d="M36 44 Q44 50 52 44"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </>
            )}
            {/* 볼터치 */}
            <ellipse cx="30" cy="41" rx="3.4" ry="2" fill="#D94826" opacity="0.35" />
            <ellipse cx="58" cy="41" rx="3.4" ry="2" fill="#D94826" opacity="0.35" />
            {/* 상의 이니셜 */}
            <text
              x="44"
              y="76"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="14"
              fontWeight="800"
            >
              {initial}
            </text>
          </svg>
        )}
      </div>

      {/* 보드게임 말 받침 */}
      {costume === 'board' && (
        <span
          className="pointer-events-none absolute -bottom-1 left-1/2 h-2 w-10 -translate-x-1/2 rounded border border-[#18181B] bg-[var(--surface)]"
          aria-hidden="true"
        />
      )}

      {/* 점프 헤드밴드 */}
      {costume === 'jump' && (
        <span
          className="pointer-events-none absolute -top-1 left-1/2 z-20 h-1.5 w-8 -translate-x-1/2 rounded bg-[var(--accent)]"
          aria-hidden="true"
        />
      )}
    </div>
  );

  if (!showName) {
    return avatarVisual;
  }

  return (
    <div className={`inline-flex flex-col items-center gap-1.5 ${className}`}>
      {avatarVisual}
      <NeonNameTag student={student} size={nameSize} />
    </div>
  );
}
