import type { StudentProfile } from '../domain/types';

export type AvatarCostume = 'none' | 'astronaut' | 'chef' | 'board' | 'jump';
export type AvatarMood = 'idle' | 'happy' | 'excited' | 'oops' | 'jumping';

interface StudentAvatarProps {
  student: StudentProfile;
  size?: number;
  costume?: AvatarCostume;
  mood?: AvatarMood;
  highlighted?: boolean;
  className?: string;
}

const IDLE_DELAY_BY_STUDENT: Record<StudentProfile['id'], string> = {
  s1: '0ms',
  s2: '380ms',
  s3: '760ms',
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
      return 'animate-idle-bob';
  }
}

/**
 * 학생 얼굴 사진이 있으면 원형 크롭으로 표시하고,
 * 없으면 깔끔한 기하학 SVG 기본 얼굴을 표시한다.
 * - costume: 우주 헬멧, 요리사 모자, 보드게임 받침, 점프 밴드
 * - mood: 평상시 숨쉬기(idle), 신나는 점프(happy/excited), 오답 도리도리(oops), 높이 도약(jumping)
 */
export function StudentAvatar({
  student,
  size = 64,
  costume = 'none',
  mood = 'idle',
  highlighted = false,
  className = '',
}: StudentAvatarProps) {
  const initial = student.name.trim().slice(0, 1) || '?';
  const borderColor = highlighted ? 'var(--accent)' : 'var(--border)';
  const moodClass = getMoodAnimationClass(mood);
  const idleDelay =
    mood === 'idle' ? IDLE_DELAY_BY_STUDENT[student.id] ?? '0ms' : undefined;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${moodClass} ${className}`}
      style={{
        width: size,
        height: size,
        ...(idleDelay ? { animationDelay: idleDelay } : {}),
      }}
      aria-label={`${student.name} 캐릭터`}
    >
      {/* 요리사 모자 코스튬 (케이크 쌓기) */}
      {costume === 'chef' && (
        <svg
          viewBox="0 0 64 34"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.86),
            height: Math.round(size * 0.45),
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

      {/* 학생 개인 꾸미기 코스튬 (요리사 모자 미착용 시 또는 안경은 상시 표시) */}
      {student.hat === 'crown' && costume !== 'chef' && (
        <svg
          viewBox="0 0 56 32"
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            width: Math.round(size * 0.72),
            height: Math.round(size * 0.4),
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
            width: Math.round(size * 0.92),
            height: Math.round(size * 0.42),
            top: -Math.round(size * 0.22),
          }}
          aria-hidden="true"
        >
          {/* 왼쪽 고양이 귀 */}
          <polygon
            points="8,26 14,4 28,18"
            fill="#18181B"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon points="13,22 16,10 23,18" fill="#FBEAE5" />
          {/* 오른쪽 고양이 귀 */}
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
            width: Math.round(size * 0.92),
            height: Math.round(size * 0.56),
            top: -Math.round(size * 0.42),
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
            width: Math.round(size * 0.72),
            height: Math.round(size * 0.36),
            top: -Math.round(size * 0.18),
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
            width: Math.round(size * 0.78),
            height: Math.round(size * 0.32),
            top: Math.round(size * 0.27),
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

      {/* 우주 헬멧 외곽 링 (우주 로켓) */}
      {costume === 'astronaut' && (
        <div
          className="pointer-events-none absolute rounded-full border-2"
          style={{
            inset: -4,
            borderColor: highlighted ? 'var(--accent)' : '#18181B',
            backgroundColor: 'rgba(255, 255, 255, 0.35)',
          }}
          aria-hidden="true"
        />
      )}

      {/* excited / happy 기하 반짝임 마크 (이모지 대신 깔끔한 SVG 선) */}
      {mood === 'excited' && (
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute -top-2.5 -right-2.5 h-5 w-5"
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

      {/* 얼굴 원형 프레임 */}
      <div
        className="relative h-full w-full overflow-hidden rounded-full border-2 bg-[var(--surface)]"
        style={{
          borderColor,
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
            <rect width="80" height="80" fill="#EFECE4" />
            <path
              d="M14 82 C16 61 28 54 40 54 C52 54 64 61 66 82 Z"
              fill={student.shirtColor || '#18181B'}
            />
            <circle
              cx="40"
              cy="34"
              r="18"
              fill="#FFFFFF"
              stroke="#18181B"
              strokeWidth="2.4"
            />
            <path
              d="M23 30 C25 18 33 14 40 14 C48 14 55 19 57 30 C52 24 46 22 40 22 C33 22 27 24 23 30 Z"
              fill="#18181B"
            />
            {mood === 'oops' ? (
              <>
                <path d="M31 32 L36 36 M36 32 L31 36" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
                <path d="M44 32 L49 36 M49 32 L44 36" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
                <circle cx="40" cy="43" r="3" fill="none" stroke="#18181B" strokeWidth="2" />
              </>
            ) : mood === 'happy' || mood === 'excited' ? (
              <>
                <path d="M31 34 Q34 30 37 34" fill="none" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M43 34 Q46 30 49 34" fill="none" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M33 40 Q40 48 47 40" fill="none" stroke="#D94826" strokeWidth="2.4" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="34" cy="34" r="2.2" fill="#18181B" />
                <circle cx="46" cy="34" r="2.2" fill="#18181B" />
                <path
                  d="M34 41 Q40 46 46 41"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </>
            )}
            <text
              x="40"
              y="72"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13"
              fontWeight="700"
            >
              {initial}
            </text>
          </svg>
        )}

        {/* 우주 헬멧 바이저 반사선 */}
        {costume === 'astronaut' && (
          <svg
            viewBox="0 0 80 80"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path
              d="M18 28 A26 26 0 0 1 32 14"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.75"
            />
          </svg>
        )}
      </div>

      {/* 보드게임 말 받침 */}
      {costume === 'board' && (
        <span
          className="pointer-events-none absolute -bottom-1.5 left-1/2 h-2 w-8 -translate-x-1/2 rounded border border-[#18181B] bg-[var(--surface)]"
          aria-hidden="true"
        />
      )}

      {/* 점프 헤드밴드 */}
      {costume === 'jump' && (
        <span
          className="pointer-events-none absolute -top-1 left-1/2 h-1.5 w-7 -translate-x-1/2 rounded bg-[var(--accent)]"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
