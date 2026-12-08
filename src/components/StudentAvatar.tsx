import { useEffect, useMemo, useState } from 'react';
import { getStudentEquipment } from '../domain/shopCatalog';
import type { AvatarEquipment, StudentId, StudentProfile } from '../domain/types';
import { render3DAvatarSnapshot } from './avatar3d/avatarSnapshotCache';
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
  hideShadow?: boolean;
  className?: string;
}

const IDLE_DELAY_BY_STUDENT: Record<StudentId, string> = {
  s1: '0ms',
  s2: '340ms',
  s3: '680ms',
};

const NEON_THEMES: Record<
  StudentId,
  { color: string; glow: string; outerGlow: string; delay: string }
> = {
  s1: {
    color: '#47F9FF',
    glow: '#00D8FF',
    outerGlow: '#0091FF',
    delay: '0s',
  },
  s2: {
    color: '#76FF7A',
    glow: '#00E676',
    outerGlow: '#00C853',
    delay: '1.1s',
  },
  s3: {
    color: '#FF70F3',
    glow: '#FF1FD6',
    outerGlow: '#D500F9',
    delay: '2.2s',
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
 * 번개 네온 이름 글자 (배경·테두리 없음, 오로지 전격 네온 글자만 캐릭터 아래에 표시)
 * - s1: 일렉트릭 번개 시안 / s2: 볼트 네온 라임 / s3: 플라즈마 네온 핑크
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
      ? 'text-[15px] leading-tight tracking-wide'
      : size === 'lg'
        ? 'text-2xl leading-tight tracking-wider'
        : 'text-lg sm:text-xl leading-tight tracking-wide';

  return (
    <span
      className={`neon-lightning-text max-w-full truncate px-1 select-none ${sizeClass} ${className}`}
      style={{
        color: theme.color,
        animationDelay: theme.delay,
        textShadow: `0 3px 0 #0F172A, 0 0 6px #FFFFFF, 0 0 12px ${theme.glow}, 0 0 22px ${theme.outerGlow}`,
      }}
    >
      {student.name}
    </span>
  );
}

/**
 * 앱 전체 기본 3D 풀바디 캐릭터 아바타
 * - 공유 오프스크린 WebGLRenderer(render3DAvatarSnapshot)로 진짜 Three.js 3D 풀바디 PNG를 표시
 * - 발밑 3D 바닥 그림자 + 생동감 있는 점프/흔들림 모션
 * - WebGL 미지원 또는 로딩 중에만 2D SD SVG 안전 폴백 표시
 */
export function StudentAvatar({
  student,
  size = 80,
  costume = 'none',
  mood = 'idle',
  highlighted = false,
  showName = false,
  nameSize = 'md',
  hideShadow = false,
  className = '',
}: StudentAvatarProps) {
  const baseEquipment = useMemo(() => getStudentEquipment(student), [student]);

  // 게임 특수 코스튬 반영된 최종 5슬롯 장비
  const resolvedEquipment = useMemo<AvatarEquipment>(() => {
    const resolvedTop =
      baseEquipment.top !== 'top-hoodie'
        ? baseEquipment.top
        : costume === 'astronaut'
          ? 'top-space'
          : costume === 'chef'
            ? 'top-chef'
            : costume === 'board'
              ? 'top-explorer'
              : 'top-hoodie';

    const resolvedHat =
      baseEquipment.hat !== 'hat-none'
        ? baseEquipment.hat
        : costume === 'astronaut'
          ? 'hat-astronaut-helmet'
          : 'hat-none';

    return {
      ...baseEquipment,
      top: resolvedTop,
      hat: resolvedHat,
    };
  }, [baseEquipment, costume]);

  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void render3DAvatarSnapshot(student, resolvedEquipment).then((url) => {
      if (!cancelled && url) {
        setSnapshotUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [student, resolvedEquipment]);

  const moodClass = getMoodAnimationClass(mood);
  const idleDelay =
    mood === 'idle' ? IDLE_DELAY_BY_STUDENT[student.id] ?? '0ms' : undefined;
  const neonTheme = NEON_THEMES[student.id] ?? NEON_THEMES.s1;
  const isCheering = mood === 'happy' || mood === 'excited' || mood === 'jumping';

  const displayWidth = Math.round(size * 1.08);
  const displayHeight = Math.round(size * 1.32);

  const characterVisual = snapshotUrl ? (
    <div
      className={`relative inline-flex shrink-0 flex-col items-center overflow-visible select-none ${
        showName ? '' : className
      }`}
      aria-label={`${student.name} 3D 캐릭터`}
    >
      <div
        className={`relative z-10 flex items-center justify-center ${moodClass}`}
        style={{
          width: displayWidth,
          height: displayHeight,
          ...(idleDelay ? { animationDelay: idleDelay } : {}),
        }}
      >
        {mood === 'excited' && (
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute -top-1 -right-1 z-20 h-5 w-5"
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

        <img
          src={snapshotUrl}
          alt={`${student.name} 3D 캐릭터`}
          draggable={false}
          className="h-full w-full object-contain"
          style={{
            filter: highlighted
              ? `drop-shadow(0 0 7px ${neonTheme.glow}AA) drop-shadow(0 6px 8px rgba(24,24,27,0.28))`
              : 'drop-shadow(0 5px 7px rgba(24,24,27,0.24))',
          }}
        />
      </div>

      {/* 발밑 타원형 3D 바닥 그림자 (hideShadow=true일 때는 완전히 숨김) */}
      {!hideShadow && (
        <span
          className="shadow-floor-3d pointer-events-none -mt-2 block"
          style={{
            width: Math.round(size * 0.72),
            height: Math.max(8, Math.round(size * 0.14)),
          }}
          aria-hidden="true"
        />
      )}
    </div>
  ) : (
    /* WebGL 미지원 / 초기 로딩 중 안전 2D SD 폴백 */
    <div
      className={`relative inline-flex shrink-0 flex-col items-center overflow-visible select-none ${moodClass} ${
        showName ? '' : className
      }`}
      style={idleDelay ? { animationDelay: idleDelay } : undefined}
      aria-label={`${student.name} 캐릭터`}
    >
      <div
        className="relative z-10 shrink-0 overflow-visible"
        style={{ width: size, height: size }}
      >
        <HatLayerSvg hatId={resolvedEquipment.hat} size={size} />
        <div
          className="relative h-full w-full overflow-hidden bg-[#FFF6EC]"
          style={{
            borderRadius: '47% 47% 44% 44% / 49% 49% 46% 46%',
            border: '2.5px solid #FFFFFF',
            boxShadow: '0 0 0 2px #18181B, 0 5px 10px rgba(24,24,27,0.22)',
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
            <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
              <rect width="80" height="80" fill="#FFF6EC" />
              <path
                d="M0 28 C8 6 24 0 40 0 C56 0 72 6 80 28 C68 18 56 16 40 16 C24 16 12 18 0 28 Z"
                fill="#18181B"
              />
              <circle cx="28" cy="42" r="3.8" fill="#18181B" />
              <circle cx="52" cy="42" r="3.8" fill="#18181B" />
              <path d="M30 55 Q40 63 50 55" fill="none" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
            </svg>
          )}
        </div>
      </div>

      <div
        className="relative z-0 flex justify-center"
        style={{ marginTop: -Math.round(size * 0.13) }}
      >
        <OutfitBodySvg
          topId={resolvedEquipment.top}
          bottomId={resolvedEquipment.bottom}
          rightHandId={resolvedEquipment.rightHand}
          leftHandId={resolvedEquipment.leftHand}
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
    <div className={`inline-flex flex-col items-center gap-0.5 ${className}`}>
      {characterVisual}
      <NeonNameTag student={student} size={nameSize} className="-mt-0.5" />
    </div>
  );
}
