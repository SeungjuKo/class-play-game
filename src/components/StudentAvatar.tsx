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
 * 개성 만점 네온 사인 이름표
 * - s1: 일렉트릭 시안 / s2: 네온 민트·라임 / s3: 네온 핫핑크·마젠타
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
 * 대두(SD/치비) 캐릭터 하단 옷 몸통 SVG (몸통 + 흔들리는 팔 + 아장아장 다리)
 * - costume에 따라 우주복 / 요리사 재킷 / 탐험가 조끼 / 시그니처 후드티 자동 착용
 */
function CharacterBodySvg({
  costume,
  shirtColor,
  cheering,
  width,
  height,
}: {
  costume: AvatarCostume;
  shirtColor: string;
  cheering: boolean;
  width: number;
  height: number;
}) {
  const leftArmClass = cheering ? 'animate-arm-cheer-left' : 'animate-arm-wave-left';
  const rightArmClass = cheering ? 'animate-arm-cheer-right' : 'animate-arm-wave-right';

  const bodyFill =
    costume === 'astronaut'
      ? '#FFFFFF'
      : costume === 'chef'
        ? '#FFFFFF'
        : costume === 'board'
          ? '#FDE68A'
          : shirtColor || '#2563EB';

  const sleeveFill =
    costume === 'astronaut'
      ? '#EFECE4'
      : costume === 'chef'
        ? '#FFFFFF'
        : costume === 'board'
          ? '#FFFFFF'
          : shirtColor || '#2563EB';

  const shoeFill =
    costume === 'astronaut'
      ? '#D94826'
      : costume === 'chef'
        ? '#18181B'
        : costume === 'board'
          ? '#92400E'
          : '#18181B';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 100 56"
      className="pointer-events-none overflow-visible"
      aria-hidden="true"
    >
      {/* 왼팔 */}
      <g className={leftArmClass}>
        <path
          d="M27 12 C14 14 7 22 10 29 C13 34 22 30 28 24 Z"
          fill={sleeveFill}
          stroke="#18181B"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="11" cy="27" r="4.5" fill="#FFE4C4" stroke="#18181B" strokeWidth="2.2" />
      </g>

      {/* 오른팔 */}
      <g className={rightArmClass}>
        <path
          d="M73 12 C86 14 93 22 90 29 C87 34 78 30 72 24 Z"
          fill={sleeveFill}
          stroke="#18181B"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="89" cy="27" r="4.5" fill="#FFE4C4" stroke="#18181B" strokeWidth="2.2" />
      </g>

      {/* 왼다리 */}
      <g className="animate-leg-waddle-left">
        <rect
          x="32"
          y="35"
          width="13"
          height="13"
          rx="4"
          fill={costume === 'astronaut' ? '#FFFFFF' : '#3F3F46'}
          stroke="#18181B"
          strokeWidth="2.6"
        />
        <ellipse
          cx="37"
          cy="49"
          rx="9"
          ry="4.8"
          fill={shoeFill}
          stroke="#18181B"
          strokeWidth="2.4"
        />
      </g>

      {/* 오른다리 */}
      <g className="animate-leg-waddle-right">
        <rect
          x="55"
          y="35"
          width="13"
          height="13"
          rx="4"
          fill={costume === 'astronaut' ? '#FFFFFF' : '#3F3F46'}
          stroke="#18181B"
          strokeWidth="2.6"
        />
        <ellipse
          cx="63"
          cy="49"
          rx="9"
          ry="4.8"
          fill={shoeFill}
          stroke="#18181B"
          strokeWidth="2.4"
        />
      </g>

      {/* 메인 몸통 옷 */}
      <path
        d="M27 8 C27 4 73 4 73 8 L77 35 C77 39 73 41 68 41 H32 C27 41 23 39 23 35 Z"
        fill={bodyFill}
        stroke="#18181B"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />

      {/* 코스튬별 디테일 */}
      {costume === 'astronaut' && (
        <>
          {/* 우주복 가슴 계기판 + 벨트 */}
          <rect x="37" y="15" width="26" height="12" rx="3" fill="#F7F5F0" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="44" cy="21" r="2.8" fill="#D94826" />
          <circle cx="52" cy="21" r="2.4" fill="#2563EB" />
          <rect x="57" y="19" width="3.5" height="4" fill="#16A34A" />
          <line x1="25" y1="33" x2="75" y2="33" stroke="#D94826" strokeWidth="4" />
        </>
      )}

      {costume === 'chef' && (
        <>
          {/* 요리사 빨간 스카프 + 앞치마 단추 */}
          <polygon points="36,8 64,8 50,21" fill="#D94826" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="44" cy="28" r="2.2" fill="#18181B" />
          <circle cx="56" cy="28" r="2.2" fill="#18181B" />
          <rect x="31" y="33" width="38" height="8" rx="2" fill="#F7F5F0" stroke="#18181B" strokeWidth="2" />
        </>
      )}

      {costume === 'board' && (
        <>
          {/* 탐험가 배낭 끈 + 조끼 포켓 */}
          <line x1="35" y1="7" x2="35" y2="40" stroke="#92400E" strokeWidth="4" />
          <line x1="65" y1="7" x2="65" y2="40" stroke="#92400E" strokeWidth="4" />
          <rect x="42" y="21" width="16" height="11" rx="2" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          <circle cx="50" cy="26" r="2.2" fill="#D94826" />
        </>
      )}

      {(costume === 'none' || costume === 'jump') && (
        <>
          {/* 귀여운 후드티 목끈 + 앞주머니 */}
          <path d="M40 9 Q50 17 60 9" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="44" y1="13" x2="44" y2="21" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="56" y1="13" x2="56" y2="21" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M37 26 H63 L66 36 H34 Z"
            fill="#FFFFFF"
            fillOpacity="0.3"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

/**
 * 귀여운 대두(SD/치비) 캐릭터 아바타
 * - 상단: 아주 큰 계란형 얼굴(사진 `object-cover` 또는 기본 SVG 얼굴) + 흰색 스티커 테두리
 * - 하단: 얼굴 턱 바로 아래에 자연스럽게 연결되는 옷 몸통 SVG + 흔들리는 팔·다리
 */
export function StudentAvatar({
  student,
  size = 80,
  costume = 'none',
  mood = 'idle',
  highlighted = false,
  showName = false,
  nameSize = 'md',
  className = '',
}: StudentAvatarProps) {
  const moodClass = getMoodAnimationClass(mood);
  const idleDelay =
    mood === 'idle' ? IDLE_DELAY_BY_STUDENT[student.id] ?? '0ms' : undefined;
  const neonTheme = NEON_THEMES[student.id] ?? NEON_THEMES.s1;
  const cheering = mood === 'happy' || mood === 'excited' || mood === 'jumping';

  const bodyWidth = Math.round(size * 0.84);
  const bodyHeight = Math.round(size * 0.46);
  const overlapPx = Math.round(size * 0.13);

  const headBoxShadow = highlighted
    ? `0 0 0 2px #18181B, 0 0 10px ${neonTheme.glow}AA, 0 5px 10px rgba(24,24,27,0.24)`
    : '0 0 0 2px #18181B, 0 5px 10px rgba(24,24,27,0.22)';

  const characterVisual = (
    <div
      className={`relative inline-flex shrink-0 flex-col items-center overflow-visible select-none ${moodClass} ${
        showName ? '' : className
      }`}
      style={idleDelay ? { animationDelay: idleDelay } : undefined}
      aria-label={`${student.name} 캐릭터`}
    >
      {/* 상단: 큰 대두 얼굴 영역 */}
      <div
        className="relative z-10 shrink-0 overflow-visible"
        style={{ width: size, height: size }}
      >
        {/* 요리사 모자 코스튬 */}
        {costume === 'chef' && (
          <svg
            viewBox="0 0 64 34"
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
            style={{
              width: Math.round(size * 0.84),
              height: Math.round(size * 0.44),
              top: -Math.round(size * 0.32),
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

        {/* 학생 개인 꾸미기 모자/안경 코스튬 */}
        {student.hat === 'crown' && costume !== 'chef' && (
          <svg
            viewBox="0 0 56 32"
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
            style={{
              width: Math.round(size * 0.68),
              height: Math.round(size * 0.38),
              top: -Math.round(size * 0.27),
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
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
            style={{
              width: Math.round(size * 0.88),
              height: Math.round(size * 0.4),
              top: -Math.round(size * 0.19),
            }}
            aria-hidden="true"
          >
            <polygon points="8,26 14,4 28,18" fill="#18181B" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
            <polygon points="13,22 16,10 23,18" fill="#FBEAE5" />
            <polygon points="56,26 50,4 36,18" fill="#18181B" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
            <polygon points="51,22 48,10 41,18" fill="#FBEAE5" />
          </svg>
        )}

        {student.hat === 'wizard' && costume !== 'chef' && (
          <svg
            viewBox="0 0 64 40"
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
            style={{
              width: Math.round(size * 0.88),
              height: Math.round(size * 0.54),
              top: -Math.round(size * 0.39),
            }}
            aria-hidden="true"
          >
            <path d="M32 3 L48 30 L16 30 Z" fill="#2563EB" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
            <ellipse cx="32" cy="31" rx="27" ry="6" fill="#1D4ED8" stroke="#18181B" strokeWidth="2.4" />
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
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
            style={{
              width: Math.round(size * 0.68),
              height: Math.round(size * 0.34),
              top: -Math.round(size * 0.15),
            }}
            aria-hidden="true"
          >
            <path d="M28 14 L8 4 C4 8 4 20 8 24 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M28 14 L48 4 C52 8 52 20 48 24 Z" fill="#D94826" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
            <circle cx="28" cy="14" r="5" fill="#FBEAE5" stroke="#18181B" strokeWidth="2.2" />
          </svg>
        )}

        {student.hat === 'glasses' && (
          <svg
            viewBox="0 0 64 26"
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
            style={{
              width: Math.round(size * 0.72),
              height: Math.round(size * 0.3),
              top: Math.round(size * 0.3),
            }}
            aria-hidden="true"
          >
            <circle cx="18" cy="13" r="10" fill="#FFFFFF" fillOpacity="0.28" stroke="#18181B" strokeWidth="2.8" />
            <circle cx="46" cy="13" r="10" fill="#FFFFFF" fillOpacity="0.28" stroke="#18181B" strokeWidth="2.8" />
            <line x1="28" y1="13" x2="36" y2="13" stroke="#18181B" strokeWidth="2.8" />
          </svg>
        )}

        {/* 우주 헬멧 유리 돔 */}
        {costume === 'astronaut' && (
          <div
            className="pointer-events-none absolute z-20 rounded-full border-2"
            style={{
              inset: -4,
              borderColor: highlighted ? 'var(--accent)' : '#18181B',
              backgroundColor: 'rgba(255, 255, 255, 0.14)',
            }}
            aria-hidden="true"
          />
        )}

        {/* 점프 헤드밴드 */}
        {costume === 'jump' && (
          <span
            className="pointer-events-none absolute top-1 left-1/2 z-20 h-2 w-10 -translate-x-1/2 rounded border border-[#18181B] bg-[var(--accent)]"
            aria-hidden="true"
          />
        )}

        {/* excited 반짝임 마크 */}
        {mood === 'excited' && (
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute -top-2 -right-2 z-30 h-5 w-5"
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

        {/* 부드러운 계란형 큰 얼굴 컨테이너 + 흰색 스티커 테두리 + 잉크 외곽선 */}
        <div
          className="relative h-full w-full overflow-hidden bg-[#FFF6EC]"
          style={{
            borderRadius: '47% 47% 44% 44% / 49% 49% 46% 46%',
            border: '2.5px solid #FFFFFF',
            boxShadow: headBoxShadow,
          }}
        >
          {student.photoDataUrl ? (
            <img
              src={student.photoDataUrl}
              alt={`${student.name} 얼굴`}
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <svg
              viewBox="0 0 80 80"
              className="h-full w-full"
              role="img"
              aria-label={`${student.name} 기본 얼굴`}
            >
              <rect width="80" height="80" fill="#FFF6EC" />
              {/* 앞머리 */}
              <path
                d="M0 28 C8 6 24 0 40 0 C56 0 72 6 80 28 C68 18 56 16 40 16 C24 16 12 18 0 28 Z"
                fill="#18181B"
              />
              {/* 표정 */}
              {mood === 'oops' ? (
                <>
                  <path d="M23 38 L31 45 M31 38 L23 45" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
                  <path d="M49 38 L57 45 M57 38 L49 45" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
                  <circle cx="40" cy="57" r="4.5" fill="none" stroke="#18181B" strokeWidth="2.8" />
                </>
              ) : mood === 'happy' || mood === 'excited' ? (
                <>
                  <path d="M22 42 Q27 35 32 42" fill="none" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M48 42 Q53 35 58 42" fill="none" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M28 53 Q40 66 52 53" fill="none" stroke="#D94826" strokeWidth="3.4" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <circle cx="28" cy="42" r="3.8" fill="#18181B" />
                  <circle cx="26.8" cy="40.5" r="1.2" fill="#FFFFFF" />
                  <circle cx="52" cy="42" r="3.8" fill="#18181B" />
                  <circle cx="50.8" cy="40.5" r="1.2" fill="#FFFFFF" />
                  <path d="M30 55 Q40 63 50 55" fill="none" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
                </>
              )}
              {/* 볼터치 */}
              <ellipse cx="19" cy="50" rx="5.5" ry="3.2" fill="#D94826" opacity="0.32" />
              <ellipse cx="61" cy="50" rx="5.5" ry="3.2" fill="#D94826" opacity="0.32" />
            </svg>
          )}
        </div>
      </div>

      {/* 하단: 얼굴 턱 바로 아래에 연결되는 귀여운 옷 몸통 + 흔들리는 팔다리 SVG */}
      <div
        className="relative z-0 flex justify-center"
        style={{ marginTop: -overlapPx }}
      >
        <CharacterBodySvg
          costume={costume}
          shirtColor={student.shirtColor}
          cheering={cheering}
          width={bodyWidth}
          height={bodyHeight}
        />
      </div>
    </div>
  );

  if (!showName) {
    return characterVisual;
  }

  return (
    <div className={`inline-flex flex-col items-center gap-1.5 ${className}`}>
      {characterVisual}
      <NeonNameTag student={student} size={nameSize} />
    </div>
  );
}
