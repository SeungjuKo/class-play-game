interface ShapeMarkerProps {
  index: number;
  size?: number;
  active?: boolean;
  className?: string;
}

/**
 * 무지개 배지 대신 원·세모·네모·마름모 SVG 기하 도형 마커.
 * 보기 0~3에 일관된 시각 기호를 부여한다.
 */
export function ShapeMarker({
  index,
  size = 22,
  active = false,
  className = '',
}: ShapeMarkerProps) {
  const strokeColor = active ? 'var(--accent-text)' : 'var(--text)';
  const fillColor = active ? 'var(--accent-text)' : 'none';
  const normalized = ((index % 4) + 4) % 4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {normalized === 0 && (
        <circle
          cx="12"
          cy="12"
          r="7.5"
          fill={fillColor}
          fillOpacity={active ? 0.2 : 0}
          stroke={strokeColor}
          strokeWidth="2.4"
        />
      )}
      {normalized === 1 && (
        <polygon
          points="12,4 20.5,19 3.5,19"
          fill={fillColor}
          fillOpacity={active ? 0.2 : 0}
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {normalized === 2 && (
        <rect
          x="5"
          y="5"
          width="14"
          height="14"
          rx="1.5"
          fill={fillColor}
          fillOpacity={active ? 0.2 : 0}
          stroke={strokeColor}
          strokeWidth="2.4"
        />
      )}
      {normalized === 3 && (
        <polygon
          points="12,3.5 20.5,12 12,20.5 3.5,12"
          fill={fillColor}
          fillOpacity={active ? 0.2 : 0}
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
