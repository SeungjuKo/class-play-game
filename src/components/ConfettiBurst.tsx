import type { CSSProperties } from 'react';

interface ConfettiBurstProps {
  /** 0보다 큰 값으로 변경될 때마다 페이퍼 커팅 컨페티 폭발이 재생된다 */
  triggerKey: number;
  className?: string;
}

type ShapeKind = 'circle' | 'triangle' | 'square' | 'star';

interface ParticleSpec {
  id: number;
  shape: ShapeKind;
  color: string;
  tx: number;
  ty: number;
  rot: number;
  size: number;
  delayMs: number;
}

/**
 * 시안 A 페이퍼 커팅 팔레트(버밀리온 코랄, 잉크 차콜, 웜 페이퍼 보더, 화이트)만 사용하는
 * 18개 결정론적(deterministic) 기하 도형 파티클 스펙
 */
const PARTICLES: ParticleSpec[] = [
  { id: 0, shape: 'star', color: '#D94826', tx: -135, ty: -92, rot: -220, size: 14, delayMs: 0 },
  { id: 1, shape: 'square', color: '#18181B', tx: -102, ty: -124, rot: 180, size: 11, delayMs: 25 },
  { id: 2, shape: 'circle', color: '#D94826', tx: -62, ty: -138, rot: -140, size: 10, delayMs: 40 },
  { id: 3, shape: 'triangle', color: '#57534E', tx: -24, ty: -146, rot: 260, size: 13, delayMs: 15 },
  { id: 4, shape: 'star', color: '#18181B', tx: 22, ty: -148, rot: -240, size: 14, delayMs: 30 },
  { id: 5, shape: 'square', color: '#D94826', tx: 66, ty: -134, rot: 210, size: 11, delayMs: 10 },
  { id: 6, shape: 'circle', color: '#18181B', tx: 108, ty: -116, rot: -190, size: 10, delayMs: 45 },
  { id: 7, shape: 'triangle', color: '#D94826', tx: 140, ty: -86, rot: 240, size: 13, delayMs: 20 },
  { id: 8, shape: 'square', color: '#DDD7CC', tx: -150, ty: -42, rot: -270, size: 12, delayMs: 50 },
  { id: 9, shape: 'circle', color: '#D94826', tx: -118, ty: -58, rot: 160, size: 9, delayMs: 65 },
  { id: 10, shape: 'triangle', color: '#18181B', tx: -78, ty: -88, rot: -200, size: 12, delayMs: 35 },
  { id: 11, shape: 'star', color: '#D94826', tx: -10, ty: -110, rot: 310, size: 15, delayMs: 5 },
  { id: 12, shape: 'circle', color: '#57534E', tx: 44, ty: -96, rot: -150, size: 9, delayMs: 55 },
  { id: 13, shape: 'square', color: '#18181B', tx: 88, ty: -78, rot: 230, size: 11, delayMs: 30 },
  { id: 14, shape: 'star', color: '#D94826', tx: 126, ty: -48, rot: -280, size: 14, delayMs: 45 },
  { id: 15, shape: 'triangle', color: '#DDD7CC', tx: 152, ty: -26, rot: 195, size: 12, delayMs: 60 },
  { id: 16, shape: 'circle', color: '#18181B', tx: -46, ty: -54, rot: -120, size: 8, delayMs: 70 },
  { id: 17, shape: 'square', color: '#D94826', tx: 52, ty: -52, rot: 175, size: 10, delayMs: 75 },
];

/**
 * 페이퍼 커팅 스타일의 단색 기하 도형(원·세모·네모·별) 종이 컨페티 폭발 컴포넌트.
 * 부모 요소는 `relative`여야 한다.
 */
export function ConfettiBurst({ triggerKey, className = '' }: ConfettiBurstProps) {
  if (triggerKey <= 0) {
    return null;
  }

  return (
    <div
      key={triggerKey}
      className={`pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden ${className}`}
      aria-hidden="true"
    >
      {PARTICLES.map((p) => {
        const style = {
          '--tx': `${p.tx}px`,
          '--ty': `${p.ty}px`,
          '--rot': `${p.rot}deg`,
          animationDelay: `${p.delayMs}ms`,
        } as CSSProperties;

        return (
          <svg
            key={p.id}
            width={p.size}
            height={p.size}
            viewBox="0 0 16 16"
            className="animate-confetti-fly absolute"
            style={style}
          >
            {p.shape === 'circle' && (
              <circle cx="8" cy="8" r="6" fill={p.color} stroke="#18181B" strokeWidth="1.2" />
            )}
            {p.shape === 'square' && (
              <rect
                x="2.5"
                y="2.5"
                width="11"
                height="11"
                rx="1"
                fill={p.color}
                stroke="#18181B"
                strokeWidth="1.2"
              />
            )}
            {p.shape === 'triangle' && (
              <polygon
                points="8,1.5 14.5,14 1.5,14"
                fill={p.color}
                stroke="#18181B"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            )}
            {p.shape === 'star' && (
              <polygon
                points="8,1 10.1,5.6 15,6.2 11.4,9.6 12.3,14.5 8,12.1 3.7,14.5 4.6,9.6 1,6.2 5.9,5.6"
                fill={p.color}
                stroke="#18181B"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
            )}
          </svg>
        );
      })}
    </div>
  );
}
