import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Eraser, Trash2 } from 'lucide-react';
import type { StudentProfile } from '../domain/types';
import { StudentAvatar } from '../components/StudentAvatar';

interface WhiteboardPageProps {
  students: StudentProfile[];
  onNavigate: (path: string) => void;
}

const PEN_COLORS = [
  { label: '잉크', color: '#18181B' },
  { label: '코랄', color: '#D94826' },
  { label: '블루', color: '#2563EB' },
  { label: '그린', color: '#16A34A' },
] as const;

interface StudentCanvasBoardProps {
  student: StudentProfile;
}

/**
 * 개별 학생 전용 독립 드로잉 캔버스 카드
 */
function StudentCanvasBoard({ student }: StudentCanvasBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [penColor, setPenColor] = useState<string>('#18181B');
  const [erasing, setErasing] = useState<boolean>(false);
  const [thick, setThick] = useState<boolean>(false);

  const fillWhiteBackground = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fillWhiteBackground(canvas);
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = erasing ? '#FFFFFF' : penColor;
    const radius = erasing ? 14 : thick ? 5 : 2.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nextPt = getCanvasPoint(e);
    const prevPt = lastPointRef.current ?? nextPt;

    ctx.strokeStyle = erasing ? '#FFFFFF' : penColor;
    ctx.lineWidth = erasing ? 28 : thick ? 10 : 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(prevPt.x, prevPt.y);
    ctx.lineTo(nextPt.x, nextPt.y);
    ctx.stroke();

    lastPointRef.current = nextPt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fillWhiteBackground(canvas);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `${student.name}_보드.png`;
    link.click();
  };

  return (
    <section className="flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--surface)] p-3.5">
      {/* 학생 헤더 */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-2.5">
          <StudentAvatar student={student} size={40} />
          <span className="text-base font-extrabold text-[var(--text)]">
            {student.name}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleClear}
            aria-label={`${student.name} 보드 전체 지우기`}
            className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-xs font-bold text-[var(--muted)] hover:text-[var(--accent)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>비우기</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            aria-label={`${student.name} 그림 저장`}
            className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* 드로잉 캔버스 */}
      <canvas
        ref={canvasRef}
        width={560}
        height={420}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="aspect-[4/3] w-full touch-none rounded border-2 border-[#18181B] bg-white cursor-crosshair"
      />

      {/* 펜 색상 · 굵기 · 지우개 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {PEN_COLORS.map((p) => {
            const active = !erasing && penColor === p.color;
            return (
              <button
                key={p.color}
                type="button"
                onClick={() => {
                  setErasing(false);
                  setPenColor(p.color);
                }}
                aria-label={`${p.label} 펜`}
                className={`h-8 w-8 rounded-full border-2 transition-transform ${
                  active ? 'scale-110 border-[var(--accent)]' : 'border-[#18181B]/40'
                }`}
                style={{ backgroundColor: p.color }}
              />
            );
          })}
          <button
            type="button"
            onClick={() => setErasing((prev) => !prev)}
            className={`inline-flex h-8 items-center gap-1 rounded border px-2 text-xs font-extrabold ${
              erasing
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>지우개</span>
          </button>
        </div>

        <div className="inline-flex rounded border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setThick(false)}
            className={`rounded px-2 py-1 ${
              !thick ? 'bg-[#18181B] text-white' : 'text-[var(--muted)]'
            }`}
          >
            보통
          </button>
          <button
            type="button"
            onClick={() => setThick(true)}
            className={`rounded px-2 py-1 ${
              thick ? 'bg-[#18181B] text-white' : 'text-[var(--muted)]'
            }`}
          >
            굵게
          </button>
        </div>
      </div>
    </section>
  );
}

/**
 * 우리반 3분할 손글씨 · 그림 보드 (/whiteboard)
 */
export function WhiteboardPage({ students, onNavigate }: WhiteboardPageProps) {
  const [topic, setTopic] = useState<string>(
    '오늘 배운 내용을 그림이나 글씨로 표현해 보아요!',
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 상단 바 */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex h-10 items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>홈</span>
            </button>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text)] sm:text-lg">
                우리반 3분할 손글씨 · 그림 보드
              </h1>
              <p className="text-xs text-[var(--muted)]">
                3명 친구가 각자 칸에 자유롭게 그리고 PNG로 저장해요
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/tools')}
            className="inline-flex h-10 items-center rounded border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
          >
            얼굴 교실 도구함
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* 교사 주제 입력란 */}
        <section className="rounded border border-[var(--border)] bg-[var(--surface)] p-4">
          <label
            htmlFor="whiteboard-topic"
            className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]"
          >
            오늘의 활동 주제
          </label>
          <input
            id="whiteboard-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="아이들에게 보여줄 주제를 입력하세요."
            className="h-12 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-4 text-lg font-extrabold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
          />
        </section>

        {/* 3분할 독립 드로잉 보드 */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {students.map((student) => (
            <StudentCanvasBoard key={student.id} student={student} />
          ))}
        </div>
      </main>
    </div>
  );
}
