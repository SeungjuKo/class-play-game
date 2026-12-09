import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Sparkles, Zap } from 'lucide-react';
import {
  playCollectSfx,
  playFeverStingerSfx,
  playJumpSfx,
  playSoundEffect,
  setBgmTempoMultiplier,
} from '../../domain/sound';
import type { StudentProfile } from '../../domain/types';
import type {
  PartyActionPayload,
  TogetherGameId,
  TogetherRoomState,
} from '../../transport/togetherRoom';
import { triggerHaptic } from '../gameEngine/toyEngine3d';
import { StudentAvatar } from '../StudentAvatar';

interface PartyStudentControllerProps {
  gameId: TogetherGameId;
  student: StudentProfile;
  roomState: TogetherRoomState;
  muted: boolean;
  onSendAction: (action: PartyActionPayload) => void;
}

const BRIDGE_BUTTONS = [
  { zone: 0, label: '빨강 ★', gradient: 'from-[#FDA4AF] to-[#EF4444]' },
  { zone: 1, label: '노랑 ●', gradient: 'from-[#FEF08A] to-[#F59E0B]' },
  { zone: 2, label: '초록 ▲', gradient: 'from-[#86EFAC] to-[#16A34A]' },
  { zone: 3, label: '파랑 ■', gradient: 'from-[#7DD3FC] to-[#0284C7]' },
] as const;

/**
 * 학생 태블릿 전용 8종 직관 터치 컨트롤러
 * - 전자칠판 3D 경기장과 실시간 연동
 */
export function PartyStudentController({
  gameId,
  student,
  roomState,
  muted,
  onSendAction,
}: PartyStudentControllerProps) {
  const live = roomState.liveMeta;
  const me = roomState.players.find((p) => p.id === student.id);

  // 1) 눈사람 눈덩이 크기
  const [snowSize, setSnowSize] = useState<number>(30);
  const swipeStartYRef = useRef<number | null>(null);

  // 2) 줄다리기 리듬 바 (0~100 왕복, 38~62가 초록 슈퍼 구간)
  const [rhythmPos, setRhythmPos] = useState<number>(50);
  const [tugShake, setTugShake] = useState<boolean>(false);
  const rhythmRef = useRef<number>(50);
  const tugShakeTimerRef = useRef<number | null>(null);

  // 3) 무궁화 전진 상태
  const [holdingRun, setHoldingRun] = useState<boolean>(false);

  // 6) 땅따먹기 롤러 위치
  const [rollerPos, setRollerPos] = useState<{ x: number; y: number }>({ x: 50, y: 50 });

  // 7) 보스전 필살기 게이지
  const [superCharge, setSuperCharge] = useState<number>(0);

  // 8) 무지개 징검다리 선택한 구역
  const [myZone, setMyZone] = useState<number>(0);

  // 라스트 10초 골든 타임 & 중반(18~24초) 하위권 황금 별 부스터 감지
  const remainingSec = live?.timeLeft ?? 38;
  const isGoldenTime = remainingSec <= 10 && remainingSec > 0;
  const goldenTriggeredRef = useRef<boolean>(false);

  const isMyStarBoost = useMemo(() => {
    const inMidWindow = remainingSec <= 20 && remainingSec > 14;
    if (!inMidWindow || me?.eliminated) return false;
    const alive = roomState.players.filter((p) => !p.eliminated);
    if (alive.length < 2) return false;
    const sortedAsc = [...alive].sort((a, b) => a.score - b.score);
    const maxScore = sortedAsc[sortedAsc.length - 1].score;
    const mid = Math.floor(sortedAsc.length / 2);
    const medianScore =
      sortedAsc.length % 2 === 1
        ? sortedAsc[mid].score
        : (sortedAsc[mid - 1].score + sortedAsc[mid].score) / 2;
    const halfCount = Math.floor(sortedAsc.length / 2);
    const myRank = sortedAsc.findIndex((p) => p.id === student.id);
    if (myRank < 0) return false;
    const myScore = me?.score ?? 0;
    return myScore < maxScore && (myScore < medianScore || myRank < halfCount);
  }, [remainingSec, roomState.players, student.id, me?.eliminated, me?.score]);

  useEffect(() => {
    if (isGoldenTime && !goldenTriggeredRef.current) {
      goldenTriggeredRef.current = true;
      playFeverStingerSfx(muted);
      setBgmTempoMultiplier(1.15);
      triggerHaptic('fever');
    } else if (remainingSec > 10) {
      goldenTriggeredRef.current = false;
    }
  }, [isGoldenTime, remainingSec, muted]);

  useEffect(() => {
    return () => {
      if (tugShakeTimerRef.current !== null) {
        window.clearTimeout(tugShakeTimerRef.current);
        tugShakeTimerRef.current = null;
      }
      setBgmTempoMultiplier(1.0);
    };
  }, []);

  const renderStatusBoostBanner = () => {
    if (isGoldenTime) {
      return (
        <div className="animate-pop-in flex shrink-0 items-center justify-center gap-2 rounded-2xl border-[3.5px] border-[#1e293b] bg-gradient-to-b from-[#FDE047] via-[#FACC15] to-[#F97316] px-4 py-1.5 shadow-[0_4px_0_#1e293b]">
          <Flame className="h-5 w-5 shrink-0 fill-[#DC2626] text-[#1e293b]" aria-hidden="true" />
          <span className="toy-block-title text-lg text-white sm:text-2xl">
            골든 타임! 점수 2배!
          </span>
          <Sparkles className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
        </div>
      );
    }
    if (isMyStarBoost) {
      return (
        <div className="animate-pop-in flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1.5 shadow-[0_4px_0_#1e293b]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <span className="font-jua text-base text-[#1e293b] sm:text-lg">
            황금 별 부스터! 내 파워 1.5배!
          </span>
        </div>
      );
    }
    return null;
  };

  // 줄다리기 리듬 바 애니메이션
  useEffect(() => {
    if (gameId !== 'tug') return;
    let rafId = 0;
    const tick = (now: number) => {
      const pos = 50 + Math.sin(now * 0.0062) * 44;
      rhythmRef.current = pos;
      setRhythmPos(pos);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [gameId]);

  // 폭탄이 나에게 왔을 때 진동(지원 기기)
  const isBombMine = gameId === 'bomb' && live?.bombHolderId === student.id;
  useEffect(() => {
    if (isBombMine) {
      triggerHaptic('hit');
    }
  }, [isBombMine]);

  // === 1) 우리 반 거대 눈사람 만들기 ===
  if (gameId === 'snowman') {
    const launchSnowball = () => {
      const power = Math.max(0.6, snowSize / 55);
      onSendAction({ kind: 'SNOWBALL_THROW', power });
      triggerHaptic('heavy');
      playJumpSfx(muted);
      setSnowSize(28);
    };
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            swipeStartYRef.current = e.clientY;
            setSnowSize((s) => Math.min(100, s + 16));
            triggerHaptic('tap');
            playSoundEffect('pop', muted);
          }}
          onPointerMove={(e) => {
            if (swipeStartYRef.current === null) return;
            if (e.clientY - swipeStartYRef.current < -55) {
              swipeStartYRef.current = null;
              launchSnowball();
            } else {
              setSnowSize((s) => Math.min(100, s + 2.5));
            }
          }}
          onPointerUp={() => {
            if (snowSize >= 70) launchSnowball();
            swipeStartYRef.current = null;
          }}
          className="toy-block flex min-h-0 flex-1 flex-col items-center justify-between bg-gradient-to-b from-[#BAE6FD] via-[#E0F2FE] to-[#FFFFFF] p-6 text-center touch-none select-none"
          style={{ touchAction: 'none' }}
        >
          <div className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-5 py-1.5 shadow-[0_4px_0_#1e293b]">
            <span className="font-jua text-lg text-[#1e293b] sm:text-xl">
              문질러 눈덩이를 키우고 위로 쓱 던져요! (완성 {live?.coopProgress ?? 0}%)
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center">
            <div
              className="flex items-center justify-center rounded-full border-[5px] border-[#1e293b] bg-white shadow-[0_10px_0_#94A3B8] transition-all duration-100"
              style={{ width: 96 + snowSize * 1.4, height: 96 + snowSize * 1.4 }}
            >
              <span className="font-jua text-2xl text-[#0284C7]">위로 쓱!</span>
            </div>
          </div>

          <p className="font-jua text-lg tabular-nums text-[#0369A1]">내 점수: {me?.score ?? 0}점</p>
        </div>
      </div>
    );
  }

  // === 2) 청팀 백팀 3D 줄다리기 ===
  if (gameId === 'tug') {
    const isBlue = me?.team !== 'white';
    const handleTugTap = () => {
      const inGreen = rhythmRef.current >= 36 && rhythmRef.current <= 64;
      onSendAction({ kind: 'TUG_PULL', power: inGreen ? 2.0 : 0.7 });
      if (inGreen) {
        playCollectSfx(5, muted);
        triggerHaptic('heavy');
        setTugShake(true);
        if (tugShakeTimerRef.current !== null) {
          window.clearTimeout(tugShakeTimerRef.current);
        }
        tugShakeTimerRef.current = window.setTimeout(() => {
          tugShakeTimerRef.current = null;
          setTugShake(false);
        }, 220);
      } else {
        triggerHaptic('tap');
        playSoundEffect('pop', muted);
      }
    };
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            handleTugTap();
          }}
          className={`toy-block flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-between p-6 text-center touch-none select-none ${
            isBlue
              ? 'bg-gradient-to-b from-[#93C5FD] to-[#2563EB]'
              : 'bg-gradient-to-b from-[#FFFFFF] to-[#E2E8F0]'
          } ${tugShake ? 'animate-screen-shake' : ''}`}
          style={{ touchAction: 'none' }}
        >
          <span className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-5 py-1.5 font-jua text-xl text-[#1e293b] shadow-[0_4px_0_#1e293b]">
            나는 {isBlue ? '청팀!' : '백팀!'} · 초록 구간에서 화면을 톡!
          </span>

          {/* 리듬 바 */}
          <div className="relative h-16 w-full max-w-xl overflow-hidden rounded-full border-[4px] border-[#1e293b] bg-white shadow-[0_6px_0_#1e293b]">
            <div className="absolute inset-y-0 left-[36%] w-[28%] bg-[#4ADE80]" />
            <div
              className="absolute top-1/2 h-12 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#1e293b] bg-[#FACC15]"
              style={{ left: `${rhythmPos}%` }}
            />
          </div>

          <span className="toy-block-title text-3xl text-white">화면을 톡톡 당겨요!</span>
        </div>
      </div>
    );
  }

  // === 3) 무궁화 꽃이 피었습니다 3D ===
  if (gameId === 'redlight') {
    const st = live?.redLightState ?? 'green';
    const bgClass =
      st === 'red'
        ? 'from-[#FCA5A5] to-[#EF4444]'
        : st === 'warning'
          ? 'from-[#FEF08A] to-[#F59E0B]'
          : 'from-[#86EFAC] to-[#16A34A]';
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            setHoldingRun(true);
            onSendAction({ kind: 'REDLIGHT_MOVE', moving: true });
            triggerHaptic('tap');
            playSoundEffect('pop', muted);
          }}
          onPointerUp={() => {
            setHoldingRun(false);
            onSendAction({ kind: 'REDLIGHT_MOVE', moving: false });
          }}
          onPointerCancel={() => {
            setHoldingRun(false);
            onSendAction({ kind: 'REDLIGHT_MOVE', moving: false });
          }}
          className={`toy-block flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-5 bg-gradient-to-b p-6 text-center touch-none select-none ${bgClass}`}
          style={{ touchAction: 'none' }}
        >
          <StudentAvatar
            student={student}
            size={170}
            mood={holdingRun ? 'jumping' : 'idle'}
            hideShadow
          />
          <span className="toy-block-title text-3xl text-white sm:text-5xl">
            {st === 'red'
              ? '얼음! 손 떼세요!'
              : st === 'warning'
                ? '곧 뒤돌아봐요!'
                : holdingRun
                  ? '달리는 중!!'
                  : '꾹 눌러서 전진!'}
          </span>
        </div>
      </div>
    );
  }

  // === 4) 폭탄 돌리기 팡팡! ===
  if (gameId === 'bomb') {
    const others = roomState.players.filter((p) => p.id !== student.id && !p.eliminated);
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div
          className={`toy-block flex min-h-0 flex-1 flex-col items-center justify-between p-5 text-center transition-colors ${
            isBombMine
              ? 'animate-pulse border-[#EF4444] bg-gradient-to-b from-[#FCA5A5] to-[#EF4444]'
              : 'bg-gradient-to-b from-[#FEF9C3] to-[#FDBA74]'
          }`}
        >
          <span className="rounded-full border-[3px] border-[#1e293b] bg-white px-5 py-1.5 font-jua text-xl text-[#1e293b] shadow-[0_4px_0_#1e293b]">
            {isBombMine
              ? `내 머리 위 폭탄!! (${live?.bombTimer ?? 0}초) 친구를 눌러 패스!`
              : '안전해요! 전자칠판을 보며 대기 중!'}
          </span>

          {isBombMine ? (
            <div className="grid w-full max-w-xl grid-cols-2 gap-3 sm:grid-cols-3">
              {others.map((friend) => (
                <button
                  key={friend.id}
                  type="button"
                  onClick={() => {
                    onSendAction({ kind: 'BOMB_PASS', targetId: friend.id });
                    triggerHaptic('heavy');
                    playJumpSfx(muted);
                  }}
                  className="toy-block-hud flex h-20 flex-col items-center justify-center bg-[#FEF08A] text-xl font-bold text-[#1e293b]"
                >
                  <span>{friend.name}에게</span>
                  <span className="text-xs text-[#DC2626]">폭탄 패스!</span>
                </button>
              ))}
            </div>
          ) : (
            <StudentAvatar student={student} size={170} mood="idle" hideShadow />
          )}

          <p className="font-jua text-lg tabular-nums text-[#1e293b]">내 생존 점수: {me?.score ?? 0}점</p>
        </div>
      </div>
    );
  }

  // === 5) 우당탕탕 장애물 경주 ===
  if (gameId === 'obstacle') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            swipeStartYRef.current = e.clientY;
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            onSendAction({ kind: 'OBSTACLE_MOVE', x: nx, jump: true });
            triggerHaptic('tap');
            playJumpSfx(muted);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 0 && e.pointerType !== 'touch') return;
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            const jumped = swipeStartYRef.current !== null && e.clientY - swipeStartYRef.current < -40;
            if (jumped) {
              swipeStartYRef.current = null;
              triggerHaptic('collect');
            }
            onSendAction({ kind: 'OBSTACLE_MOVE', x: nx, jump: jumped });
          }}
          onPointerUp={() => {
            swipeStartYRef.current = null;
          }}
          className="toy-block flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#FDE047] to-[#F59E0B] p-6 text-center touch-none select-none"
          style={{ touchAction: 'none' }}
        >
          <StudentAvatar student={student} size={160} mood="jumping" hideShadow />
          <span className="toy-block-title text-3xl text-white">
            좌우 드래그 이동 · 위로 쓱 점프!
          </span>
        </div>
      </div>
    );
  }

  // === 6) 보물섬 색깔 땅따먹기 ===
  if (gameId === 'territory') {
    const paintAt = (clientX: number, clientY: number, el: HTMLDivElement) => {
      const rect = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(100, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
      const py = Math.max(0, Math.min(100, ((clientY - rect.top) / Math.max(1, rect.height)) * 100));
      setRollerPos({ x: px, y: py });
      onSendAction({
        kind: 'TERRITORY_PAINT',
        x: (px / 100) * 2 - 1,
        z: (py / 100) * 2 - 1,
      });
    };
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            paintAt(e.clientX, e.clientY, e.currentTarget);
            triggerHaptic('tap');
            playSoundEffect('pop', muted);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 0 && e.pointerType !== 'touch') return;
            e.preventDefault();
            paintAt(e.clientX, e.clientY, e.currentTarget);
          }}
          className="toy-block relative flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#FEF9C3] to-[#86EFAC] p-5 touch-none select-none"
          style={{ touchAction: 'none' }}
        >
          <span className="relative z-10 rounded-full border-[3px] border-[#1e293b] bg-white px-5 py-1.5 font-jua text-lg tabular-nums text-[#1e293b]">
            손가락으로 문질러 내 색깔로 칠해요! ({me?.score ?? 0}점)
          </span>

          <div
            className="pointer-events-none absolute flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[4px] border-[#1e293b] shadow-[0_6px_0_#1e293b]"
            style={{
              left: `${rollerPos.x}%`,
              top: `${rollerPos.y}%`,
              backgroundColor: student.shirtColor,
            }}
          >
            <Sparkles className="h-8 w-8 text-white" aria-hidden="true" />
          </div>
        </div>
      </div>
    );
  }

  // === 7) 우주 운석 막아라! (협동 보스전) ===
  if (gameId === 'boss') {
    const canSuper = superCharge >= 100;
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {renderStatusBoostBanner()}
        <div className="toy-block flex min-h-0 flex-1 flex-col gap-3 bg-gradient-to-b from-[#312E81] to-[#1E1B4B] p-4 select-none">
          <div
            onPointerDown={(e) => {
              e.preventDefault();
              onSendAction({ kind: 'BOSS_LASER', x: 0, y: 0, superShot: false });
              setSuperCharge((c) => Math.min(100, c + 14));
              triggerHaptic('tap');
              playSoundEffect('pop', muted);
            }}
            className="flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-[20px] border-[3px] border-[#38BDF8] bg-[#0F172A]/60 text-center touch-none"
            style={{ touchAction: 'none' }}
          >
            <Zap className="h-20 w-20 text-[#38BDF8]" aria-hidden="true" />
            <span className="toy-block-title text-2xl text-white sm:text-4xl">
              여기를 톡톡! 레이저 발사!
            </span>
            <span className="rounded-full border-2 border-[#1e293b] bg-[#FEF08A] px-4 py-1 text-sm font-extrabold tabular-nums text-[#1e293b]">
              운석 체력 {live?.coopProgress ?? 100}%
            </span>
          </div>

          <button
            type="button"
            disabled={!canSuper}
            onClick={() => {
              if (!canSuper) return;
              onSendAction({ kind: 'BOSS_LASER', x: 0, y: 0, superShot: true });
              setSuperCharge(0);
              triggerHaptic('fever');
              playCollectSfx(6, muted);
            }}
            className={`toy-block inline-flex h-16 w-full items-center justify-center gap-2 ${
              canSuper
                ? 'animate-pulse bg-gradient-to-b from-[#FDE047] to-[#EF4444]'
                : 'bg-[#475569] opacity-60'
            }`}
          >
            <Flame className="h-6 w-6 text-white" aria-hidden="true" />
            <span className="toy-block-title text-2xl text-white">
              {canSuper ? '필살기 슈퍼 레이저 발사!' : `필살기 충전 중 (${superCharge}%)`}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // === 8) 무지개 징검다리 생존 ===
  const safeInfo = BRIDGE_BUTTONS[live?.safeZone ?? 0];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 select-none">
      {renderStatusBoostBanner()}
      <div className="flex shrink-0 items-center justify-between rounded-2xl border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-2 shadow-[0_4px_0_#1e293b]">
        <span className="font-jua text-lg text-[#1e293b] sm:text-xl">
          안전 구역: {safeInfo.label}
        </span>
        <span className="font-hud text-2xl tabular-nums text-[#DC2626]">
          {live?.bridgeCountdown ?? 10}초
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-3">
        {BRIDGE_BUTTONS.map((btn) => {
          const active = myZone === btn.zone;
          return (
            <button
              key={btn.zone}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                setMyZone(btn.zone);
                onSendAction({ kind: 'BRIDGE_MOVE', zone: btn.zone });
                triggerHaptic('tap');
                playJumpSfx(muted);
              }}
              className={`toy-block flex flex-col items-center justify-center gap-2 bg-gradient-to-b p-4 ${btn.gradient} ${
                active ? 'ring-4 ring-white' : ''
              }`}
            >
              <span className="toy-block-title text-3xl text-white sm:text-4xl">
                {btn.label}
              </span>
              {active && (
                <span className="rounded-full border-2 border-[#1e293b] bg-white px-3 py-0.5 text-xs font-extrabold text-[#1e293b]">
                  내 위치!
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
