import type { StudentProfile } from '../domain/types';

export type AvatarCostume = 'none' | 'astronaut' | 'chef' | 'board' | 'jump';

interface StudentAvatarProps {
  student: StudentProfile;
  size?: number;
  costume?: AvatarCostume;
  highlighted?: boolean;
  className?: string;
}

/**
 * 학생 얼굴 사진이 있으면 원형 크롭으로 표시하고,
 * 없으면 깔끔한 기하학 SVG 기본 얼굴을 표시한다.
 * 게임별 코스튬(우주 헬멧, 요리사 모자 등)을 선택적으로 결합할 수 있다.
 */
export function StudentAvatar({
  student,
  size = 64,
  costume = 'none',
  highlighted = false,
  className = '',
}: StudentAvatarProps) {
  const initial = student.name.trim().slice(0, 1) || '?';
  const borderColor = highlighted ? 'var(--accent)' : 'var(--border)';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label={`${student.name} 캐릭터`}
    >
      {/* 요리사 모자 코스튬 (케이크 쌓기) */}
      {costume === 'chef' && (
        <svg
          viewBox="0 0 64 34"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2"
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
            {/* 페이퍼 톤 배경 */}
            <rect width="80" height="80" fill="#EFECE4" />
            {/* 어깨 / 상의 (학생 고유 색상 유지하되 절제된 형태) */}
            <path
              d="M14 82 C16 61 28 54 40 54 C52 54 64 61 66 82 Z"
              fill={student.shirtColor || '#18181B'}
            />
            {/* 얼굴 원 */}
            <circle
              cx="40"
              cy="34"
              r="18"
              fill="#FFFFFF"
              stroke="#18181B"
              strokeWidth="2.4"
            />
            {/* 머리카락 라인 */}
            <path
              d="M23 30 C25 18 33 14 40 14 C48 14 55 19 57 30 C52 24 46 22 40 22 C33 22 27 24 23 30 Z"
              fill="#18181B"
            />
            {/* 눈 */}
            <circle cx="34" cy="34" r="2.2" fill="#18181B" />
            <circle cx="46" cy="34" r="2.2" fill="#18181B" />
            {/* 미소 */}
            <path
              d="M34 41 Q40 46 46 41"
              fill="none"
              stroke="#18181B"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* 이니셜 배지 */}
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
