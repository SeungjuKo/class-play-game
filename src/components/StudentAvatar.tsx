import { getStudentEquipment } from '../domain/shopCatalog';
import type { StudentId, StudentProfile } from '../domain/types';
import { HatLayerSvg, OutfitBodySvg } from './ShopItemArt';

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
 * 5슬롯 풀 커스텀 대두(SD/치비) 캐릭터 아바타
 * - 상단: 큰 계란형 내 얼굴 + 장착 모자(HatLayerSvg)
 * - 하단: 장착 상의·하의·오른손·왼손 소품이 결합된 움직이는 몸통(OutfitBodySvg)
 * - 상의 우선순위: 상점에서 기본 후드티(top-hoodie) 외 상의를 직접 착용 중이면 최우선 표시,
 *   기본 후드티일 때만 게임 특수 costume(astronaut/chef/board) 자동 적용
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
  const equipment = getStudentEquipment(student);
  const moodClass = getMoodAnimationClass(mood);
  const idleDelay =
    mood === 'idle' ? IDLE_DELAY_BY_STUDENT[student.id] ?? '0ms' : undefined;
  const neonTheme = NEON_THEMES[student.id] ?? NEON_THEMES.s1;
  const isCheering = mood === 'happy' || mood === 'excited' || mood === 'jumping';

  // 상의 결정 규칙
  const resolvedTopId =
    equipment.top !== 'top-hoodie'
      ? equipment.top
      : costume === 'astronaut'
        ? 'top-space'
        : costume === 'chef'
          ? 'top-chef'
          : costume === 'board'
            ? 'top-explorer'
            : 'top-hoodie';

  // 모자 결정 규칙 (상점 장착 모자 우선, 없으면 게임 요리사 모자/우주 헬멧 적용)
  const hasCustomHat = equipment.hat !== 'hat-none';
  const showChefHat = !hasCustomHat && costume === 'chef';
  const effectiveHatId = hasCustomHat
    ? equipment.hat
    : costume === 'astronaut'
      ? 'hat-astronaut-helmet'
      : 'hat-none';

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
        {/* 게임 기본 요리사 모자 (학생이 상점 모자를 착용하지 않은 경우) */}
        {showChefHat && (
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

        {/* 상점 장착 모자·머리장식 8종 */}
        <HatLayerSvg hatId={effectiveHatId} size={size} />

        {/* 점프 헤드밴드 (모자 미착용 시) */}
        {!hasCustomHat && costume === 'jump' && (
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

        {/* 부드러운 계란형 큰 얼굴 컨테이너 */}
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
              <path
                d="M0 28 C8 6 24 0 40 0 C56 0 72 6 80 28 C68 18 56 16 40 16 C24 16 12 18 0 28 Z"
                fill="#18181B"
              />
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
              <ellipse cx="19" cy="50" rx="5.5" ry="3.2" fill="#D94826" opacity="0.32" />
              <ellipse cx="61" cy="50" rx="5.5" ry="3.2" fill="#D94826" opacity="0.32" />
            </svg>
          )}
        </div>
      </div>

      {/* 하단: 5슬롯 장착 상의·하의·오른손·왼손 통합 몸통 SVG */}
      <div
        className="relative z-0 flex justify-center"
        style={{ marginTop: -overlapPx }}
      >
        <OutfitBodySvg
          topId={resolvedTopId}
          bottomId={equipment.bottom}
          rightHandId={equipment.rightHand}
          leftHandId={equipment.leftHand}
          shirtColor={student.shirtColor}
          size={size}
          isCheering={isCheering}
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
