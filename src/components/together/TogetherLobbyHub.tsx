import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Delete,
  Monitor,
  Play,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { playSoundEffect } from '../../domain/sound';
import type { StudentProfile } from '../../domain/types';
import {
  createAiFriends6,
  createRandomRoomCode,
  createTogetherHostChannel,
  createTogetherStudentChannel,
  profileToTogetherPlayer,
  TOGETHER_GAMES,
  type TogetherGameId,
  type TogetherRoomState,
} from '../../transport/togetherRoom';
import { StudentAvatar } from '../StudentAvatar';
import { SoloBumper3D } from '../solo/SoloBumper3D';
import { SoloCatch3D } from '../solo/SoloCatch3D';
import { SoloMemory3D } from '../solo/SoloMemory3D';
import { SoloMeteor3D } from '../solo/SoloMeteor3D';
import { SoloRunner3D } from '../solo/SoloRunner3D';
import { SoloSlide3D } from '../solo/SoloSlide3D';
import { SoloStack3D } from '../solo/SoloStack3D';
import { SoloWhack3D } from '../solo/SoloWhack3D';
import { TogetherPlayground3D } from './TogetherPlayground3D';

interface TogetherLobbyHubProps {
  student: StudentProfile;
  muted: boolean;
  onBackToLobby: () => void;
  onEarnCoins: (earnedCoins: number) => void;
}

type TogetherMode = 'choose' | 'student-keypad' | 'student-room' | 'host-room';

/**
 * '함께 게임하기' 듀얼 모드 통합 허브
 * - 입구 A: 방 번호로 들어가기 (학생 태블릿용 초대형 숫자 키패드 → 3D 아바타 대기실 → 동시 게임 컨트롤러)
 * - 입구 B: 전자칠판 방 만들기 (4자리 전광판 → 3D 운동장 무대 → AI 친구 6명 채우기 → 8종 게임 선택 & 시작)
 */
export function TogetherLobbyHub({
  student,
  muted,
  onBackToLobby,
  onEarnCoins,
}: TogetherLobbyHubProps) {
  const [mode, setMode] = useState<TogetherMode>('choose');

  // --- 학생 태블릿(입구 A) 상태 ---
  const [codeDraft, setCodeDraft] = useState<string>('');
  const [joinedCode, setJoinedCode] = useState<string>('');
  const [studentRoomState, setStudentRoomState] = useState<TogetherRoomState | null>(null);
  const [studentFinishedScore, setStudentFinishedScore] = useState<number | null>(null);
  const studentChannelRef = useRef<ReturnType<typeof createTogetherStudentChannel> | null>(null);

  // --- 선생님 전자칠판(입구 B) 상태 ---
  const [hostState, setHostState] = useState<TogetherRoomState>(() => ({
    roomCode: createRandomRoomCode(),
    phase: 'lobby',
    selectedGameId: 'runner',
    players: [],
    startedAt: null,
    updatedAt: Date.now(),
  }));
  const hostChannelRef = useRef<ReturnType<typeof createTogetherHostChannel> | null>(null);
  const hostStateRef = useRef<TogetherRoomState>(hostState);
  hostStateRef.current = hostState;

  // 학생 채널 연결 (입구 A 입장 시)
  useEffect(() => {
    if (mode !== 'student-room' || joinedCode.length !== 4) {
      return;
    }

    const myPlayer = profileToTogetherPlayer(student);
    const channel = createTogetherStudentChannel(joinedCode, (nextState) => {
      setStudentRoomState(nextState);
      if (nextState.phase === 'lobby') {
        setStudentFinishedScore(null);
      }
    });
    studentChannelRef.current = channel;

    // 입장 즉시 호스트에 내 꾸민 3D 아바타 전송
    channel.sendEvent({
      type: 'PLAYER_JOIN',
      roomCode: joinedCode,
      player: myPlayer,
    });

    // 호스트가 나중에 열렸을 때도 자동 합류되도록 2초마다 1회 재전송(대기실 한정)
    const retryTimer = window.setInterval(() => {
      channel.sendEvent({
        type: 'PLAYER_JOIN',
        roomCode: joinedCode,
        player: myPlayer,
      });
    }, 2200);

    return () => {
      window.clearInterval(retryTimer);
      channel.sendEvent({
        type: 'PLAYER_LEAVE',
        roomCode: joinedCode,
        playerId: student.id,
      });
      channel.destroy();
      studentChannelRef.current = null;
    };
  }, [mode, joinedCode, student]);

  // 호스트 채널 연결 (입구 B 진입 시)
  useEffect(() => {
    if (mode !== 'host-room') {
      return;
    }

    const roomCode = hostStateRef.current.roomCode;
    const channel = createTogetherHostChannel(roomCode, (event) => {
      if (event.type === 'PLAYER_JOIN') {
        setHostState((prev) => {
          const exists = prev.players.some((p) => p.id === event.player.id);
          const nextPlayers = exists
            ? prev.players.map((p) =>
                p.id === event.player.id ? { ...event.player, score: p.score } : p,
              )
            : [...prev.players, event.player];
          const next: TogetherRoomState = {
            ...prev,
            players: nextPlayers,
            updatedAt: Date.now(),
          };
          channel.publishState(next);
          return next;
        });
        playSoundEffect('pop', muted);
      } else if (event.type === 'PLAYER_SCORE') {
        setHostState((prev) => {
          const next: TogetherRoomState = {
            ...prev,
            players: prev.players.map((p) =>
              p.id === event.playerId ? { ...p, score: Math.max(p.score, event.score) } : p,
            ),
            updatedAt: Date.now(),
          };
          channel.publishState(next);
          return next;
        });
      } else if (event.type === 'PLAYER_LEAVE') {
        setHostState((prev) => {
          const next: TogetherRoomState = {
            ...prev,
            players: prev.players.filter((p) => p.id !== event.playerId),
            updatedAt: Date.now(),
          };
          channel.publishState(next);
          return next;
        });
      }
    });

    hostChannelRef.current = channel;
    channel.publishState(hostStateRef.current);

    return () => {
      channel.destroy();
      hostChannelRef.current = null;
    };
  }, [mode, muted]);

  // 호스트 게임 진행 중 AI 친구들 실시간 점수 시뮬레이션
  useEffect(() => {
    if (mode !== 'host-room' || hostState.phase !== 'playing') {
      return;
    }
    const timer = window.setInterval(() => {
      setHostState((prev) => {
        if (prev.phase !== 'playing') return prev;
        const hasAi = prev.players.some((p) => p.isAi);
        if (!hasAi) return prev;
        const next: TogetherRoomState = {
          ...prev,
          players: prev.players.map((p) =>
            p.isAi ? { ...p, score: p.score + Math.floor(Math.random() * 25 + 5) } : p,
          ),
          updatedAt: Date.now(),
        };
        hostChannelRef.current?.publishState(next);
        return next;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [mode, hostState.phase]);

  const updateAndPublishHost = (updater: (prev: TogetherRoomState) => TogetherRoomState) => {
    setHostState((prev) => {
      const next = updater(prev);
      hostChannelRef.current?.publishState(next);
      return next;
    });
  };

  const handleOpenHostRoom = () => {
    playSoundEffect('boost', muted);
    const freshCode = createRandomRoomCode();
    const initial: TogetherRoomState = {
      roomCode: freshCode,
      phase: 'lobby',
      selectedGameId: 'runner',
      players: [],
      startedAt: null,
      updatedAt: Date.now(),
    };
    setHostState(initial);
    setMode('host-room');
  };

  const hasAiFriends = useMemo(
    () => hostState.players.some((p) => p.isAi),
    [hostState.players],
  );

  const handleToggleAiFriends = () => {
    playSoundEffect('boost', muted);
    updateAndPublishHost((prev) => {
      if (prev.players.some((p) => p.isAi)) {
        return {
          ...prev,
          players: prev.players.filter((p) => !p.isAi),
          updatedAt: Date.now(),
        };
      }
      const realOnly = prev.players.filter((p) => !p.isAi);
      return {
        ...prev,
        players: [...realOnly, ...createAiFriends6()],
        updatedAt: Date.now(),
      };
    });
  };

  const handleHostStartGame = () => {
    playSoundEffect('boost', muted);
    updateAndPublishHost((prev) => ({
      ...prev,
      phase: 'playing',
      startedAt: Date.now(),
      players: prev.players.map((p) => ({ ...p, score: 0 })),
      updatedAt: Date.now(),
    }));
  };

  const handleHostBackToWaiting = () => {
    playSoundEffect('pop', muted);
    updateAndPublishHost((prev) => ({
      ...prev,
      phase: 'lobby',
      startedAt: null,
      updatedAt: Date.now(),
    }));
  };

  const handleSelectGame = (gameId: TogetherGameId) => {
    playSoundEffect('pop', muted);
    updateAndPublishHost((prev) => ({
      ...prev,
      selectedGameId: gameId,
      updatedAt: Date.now(),
    }));
  };

  // 학생 키패드 입력
  const handleKeypadDigit = (digit: string) => {
    if (codeDraft.length >= 4) return;
    playSoundEffect('pop', muted);
    setCodeDraft((prev) => prev + digit);
  };

  const handleStudentEnterRoom = () => {
    if (codeDraft.length !== 4) return;
    playSoundEffect('boost', muted);
    setJoinedCode(codeDraft);
    setStudentRoomState(null);
    setStudentFinishedScore(null);
    setMode('student-room');
  };

  const handleStudentGameFinish = (result: { score: number; summary: string }) => {
    setStudentFinishedScore(result.score);
    studentChannelRef.current?.sendEvent({
      type: 'PLAYER_SCORE',
      roomCode: joinedCode,
      playerId: student.id,
      score: result.score,
    });
    const earned = Math.max(15, Math.min(50, 15 + Math.floor(result.score / 10)));
    onEarnCoins(earned);
  };

  const sortedHostPlayers = useMemo(
    () => [...hostState.players].sort((a, b) => b.score - a.score),
    [hostState.players],
  );

  // ======================== 1) 듀얼 입구 선택 화면 ========================
  if (mode === 'choose') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              onBackToLobby();
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-4 text-base font-bold text-[#1e293b] sm:h-12 sm:px-5 sm:text-lg"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>로비로</span>
          </button>

          <h1
            className="toy-block-title pointer-events-none justify-self-center overflow-visible px-2 py-1 text-center leading-snug whitespace-nowrap text-white"
            style={{ fontSize: 'clamp(24px, 3.6vw, 44px)' }}
          >
            함께 게임하기
          </h1>
          <div />
        </header>

        <div className="mx-auto grid min-h-0 w-full max-w-5xl flex-1 grid-cols-1 gap-4 py-2 md:grid-cols-2 md:gap-6">
          {/* 입구 A: 방 번호로 들어가기 (학생 태블릿용) */}
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              setCodeDraft('');
              setMode('student-keypad');
            }}
            className="toy-block flex min-h-[240px] flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] p-6 text-center md:h-full"
          >
            <span className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1 text-sm font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
              학생 태블릿용
            </span>
            <div className="flex h-28 w-28 items-center justify-center rounded-[28px] border-[4px] border-[#1e293b] bg-white shadow-[0_6px_0_#1e293b] sm:h-32 sm:w-32">
              <Smartphone className="h-16 w-16 text-[#0284C7] sm:h-20 sm:w-20" strokeWidth={2.3} aria-hidden="true" />
            </div>
            <span
              className="font-jua leading-tight text-white"
              style={{
                fontSize: 'clamp(30px, 3.6vw, 46px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 5px 0 #1e293b',
              }}
            >
              방 번호로 들어가기
            </span>
          </button>

          {/* 입구 B: 전자칠판 방 만들기 (선생님 화면용) */}
          <button
            type="button"
            onClick={handleOpenHostRoom}
            className="toy-block flex min-h-[240px] flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#C084FC] via-[#A855F7] to-[#7C3AED] p-6 text-center md:h-full"
          >
            <span className="rounded-full border-[3px] border-[#1e293b] bg-[#FEF08A] px-4 py-1 text-sm font-extrabold text-[#1e293b] shadow-[0_3px_0_#1e293b]">
              선생님 전자칠판용
            </span>
            <div className="flex h-28 w-28 items-center justify-center rounded-[28px] border-[4px] border-[#1e293b] bg-white shadow-[0_6px_0_#1e293b] sm:h-32 sm:w-32">
              <Monitor className="h-16 w-16 text-[#7C3AED] sm:h-20 sm:w-20" strokeWidth={2.3} aria-hidden="true" />
            </div>
            <span
              className="font-jua leading-tight text-white"
              style={{
                fontSize: 'clamp(30px, 3.6vw, 46px)',
                paintOrder: 'stroke fill',
                WebkitTextStroke: '5px #1e293b',
                textShadow: '0 5px 0 #1e293b',
              }}
            >
              전자칠판 방 만들기
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ======================== 2) 입구 A: 학생 태블릿 초대형 숫자 키패드 ========================
  if (mode === 'student-keypad') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              setMode('choose');
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-4 text-base font-bold text-[#1e293b]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>뒤로</span>
          </button>
          <h1
            className="toy-block-title pointer-events-none justify-self-center whitespace-nowrap text-white"
            style={{ fontSize: 'clamp(22px, 3.2vw, 38px)' }}
          >
            방 번호 4자리 입력!
          </h1>
          <div />
        </header>

        <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col items-center justify-center gap-5 md:flex-row">
          {/* 좌측: 내 꾸민 3D 캐릭터 미리보기 */}
          <div className="toy-block hidden flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#E0F2FE] to-[#FEF9C3] px-8 py-6 md:flex">
            <StudentAvatar student={student} size={170} mood="idle" highlighted hideShadow />
            <span
              className="font-jua text-3xl text-white"
              style={{
                paintOrder: 'stroke fill',
                WebkitTextStroke: '4px #1e293b',
                textShadow: '0 4px 0 #1e293b',
              }}
            >
              {student.name}
            </span>
          </div>

          {/* 우측: 초대형 장난감 블록 숫자 키패드 */}
          <div className="toy-block flex w-full max-w-md flex-col items-center gap-3.5 bg-white p-5">
            {/* 4칸 방 번호 표시창 */}
            <div className="grid w-full grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((slot) => {
                const digit = codeDraft[slot] ?? '';
                return (
                  <div
                    key={slot}
                    className={`font-hud flex h-16 items-center justify-center rounded-2xl border-[4px] border-[#1e293b] text-4xl shadow-[inset_0_3px_0_rgba(15,23,42,0.08)] sm:h-18 ${
                      digit ? 'bg-[#FEF08A] text-[#1e293b]' : 'bg-[#F1F5F9] text-[#CBD5E1]'
                    }`}
                  >
                    {digit || '•'}
                  </div>
                );
              })}
            </div>

            {/* 0~9 초대형 키패드 */}
            <div className="grid w-full grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadDigit(digit)}
                  className="toy-block-hud font-hud flex h-14 items-center justify-center bg-[#F8FAFC] text-3xl text-[#1e293b] hover:bg-[#FEF9C3] sm:h-16"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', muted);
                  setCodeDraft('');
                }}
                className="toy-block-hud flex h-14 items-center justify-center bg-[#E2E8F0] text-base font-bold text-[#475569] sm:h-16"
              >
                지우기
              </button>
              <button
                type="button"
                onClick={() => handleKeypadDigit('0')}
                className="toy-block-hud font-hud flex h-14 items-center justify-center bg-[#F8FAFC] text-3xl text-[#1e293b] hover:bg-[#FEF9C3] sm:h-16"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', muted);
                  setCodeDraft((prev) => prev.slice(0, -1));
                }}
                aria-label="한 글자 지우기"
                className="toy-block-hud flex h-14 items-center justify-center bg-[#E2E8F0] text-[#1e293b] sm:h-16"
              >
                <Delete className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              disabled={codeDraft.length !== 4}
              onClick={handleStudentEnterRoom}
              className="toy-block h-15 w-full bg-gradient-to-b from-[#4ADE80] to-[#16A34A] disabled:opacity-45"
            >
              <span className="toy-block-title text-2xl text-white">입장!</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ======================== 3) 입구 A: 학생 대기실 & 동시 게임 컨트롤러 ========================
  if (mode === 'student-room') {
    const isPlaying = studentRoomState?.phase === 'playing' && studentFinishedScore === null;
    const activeGameId = studentRoomState?.selectedGameId ?? 'runner';

    if (isPlaying) {
      return (
        <div className="fixed inset-0 z-50 flex flex-col gap-2 bg-[var(--bg)] p-2 sm:p-3">
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-white px-4 py-2 shadow-[0_4px_0_#1e293b]">
            <div className="flex items-center gap-2">
              <span className="rounded-full border-2 border-[#1e293b] bg-[#A855F7] px-3 py-0.5 text-xs font-extrabold text-white">
                방 {joinedCode}
              </span>
              <span className="font-jua text-lg text-[#1e293b]">
                {TOGETHER_GAMES.find((g) => g.id === activeGameId)?.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('pop', muted);
                setMode('choose');
              }}
              className="toy-block-hud h-9 bg-[#F1F5F9] px-3 text-xs font-bold text-[#1e293b]"
            >
              나가기
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            {activeGameId === 'runner' && (
              <SoloRunner3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'whack' && (
              <SoloWhack3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'catch' && (
              <SoloCatch3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'stack' && (
              <SoloStack3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'memory' && (
              <SoloMemory3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'meteor' && (
              <SoloMeteor3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'bumper' && (
              <SoloBumper3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
            {activeGameId === 'slide' && (
              <SoloSlide3D student={student} muted={muted} onFinish={handleStudentGameFinish} />
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              setMode('choose');
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1.5 justify-self-start bg-[#FACC15] px-4 text-base font-bold text-[#1e293b]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>방 나가기</span>
          </button>

          <span className="toy-block-hud font-hud justify-self-center bg-white px-5 py-1.5 text-xl text-[#7C3AED] sm:text-2xl">
            방 {joinedCode}
          </span>
          <div />
        </header>

        <div className="toy-block mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#E0F2FE] via-[#FFFFFF] to-[#FEF9C3] p-6 text-center">
          <div className="animate-bubble-gentle-float rounded-[24px] border-[3.5px] border-[#1e293b] bg-[#FEF08A] px-6 py-2.5 shadow-[0_5px_0_#1e293b]">
            <p className="font-jua text-xl text-[#1e293b] sm:text-2xl">
              {studentFinishedScore !== null
                ? `완주 완료! ${studentFinishedScore}점을 전자칠판에 보냈어요!`
                : '선생님이 게임을 고르고 있어요!'}
            </p>
          </div>

          <StudentAvatar student={student} size={210} mood="excited" highlighted hideShadow />

          <span
            className="font-jua text-3xl text-white sm:text-4xl"
            style={{
              paintOrder: 'stroke fill',
              WebkitTextStroke: '5px #1e293b',
              textShadow: '0 4px 0 #1e293b',
            }}
          >
            {student.name}
          </span>

          {studentRoomState && studentRoomState.players.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {studentRoomState.players.map((p) => (
                <span
                  key={p.id}
                  className="rounded-full border-2 border-[#1e293b] bg-white px-3 py-1 text-xs font-extrabold text-[#1e293b] shadow-[0_2px_0_#1e293b]"
                >
                  {p.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ======================== 4) 입구 B: 선생님 전자칠판 방 ========================
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* 상단 초대형 전광판: 방 번호 + 인원 + AI 친구 6명 채우기 버튼 */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[24px] border-[4px] border-[#1e293b] bg-white/95 px-3 py-2 shadow-[0_6px_0_#1e293b] sm:px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', muted);
              setMode('choose');
            }}
            className="toy-block-hud inline-flex h-11 items-center gap-1 bg-[#FACC15] px-3.5 text-sm font-bold text-[#1e293b]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>나가기</span>
          </button>

          <div className="flex items-center gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-[#1e293b] px-4 py-1 text-white">
            <span className="text-xs font-extrabold text-[#94A3B8]">방 번호</span>
            <span className="font-hud text-2xl tracking-[0.22em] text-[#FACC15] sm:text-3xl">
              {hostState.roomCode}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="toy-block-hud inline-flex h-11 items-center gap-1.5 bg-[#E0F2FE] px-3.5 text-sm font-extrabold text-[#0369A1]">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{hostState.players.length}명</span>
          </span>

          <button
            type="button"
            onClick={handleToggleAiFriends}
            className={`toy-block-hud inline-flex h-11 items-center gap-1.5 px-3.5 text-sm font-bold ${
              hasAiFriends
                ? 'bg-[#DDD6FE] text-[#5B21B6]'
                : 'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#1e293b]'
            }`}
          >
            <Bot className="h-5 w-5" aria-hidden="true" />
            <span>{hasAiFriends ? 'AI 친구 비우기' : 'AI 친구 6명 채우기'}</span>
          </button>
        </div>
      </header>

      {/* 중앙: 대기실(3D 운동장 무대) 또는 진행 중(실시간 멀티플레이 순위판) */}
      {hostState.phase === 'playing' ? (
        <div className="toy-block flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-jua text-2xl text-[#1e293b] sm:text-3xl">
                {TOGETHER_GAMES.find((g) => g.id === hostState.selectedGameId)?.title} 진행 중!
              </h2>
            </div>
            <button
              type="button"
              onClick={handleHostBackToWaiting}
              className="toy-block-hud h-11 bg-[#FACC15] px-4 text-sm font-bold text-[#1e293b]"
            >
              대기실로 돌아가기
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {sortedHostPlayers.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-2xl border-[3px] border-[#1e293b] px-4 py-3 shadow-[0_4px_0_#1e293b] ${
                  idx === 0
                    ? 'bg-[#FEF08A]'
                    : idx === 1
                      ? 'bg-[#E0F2FE]'
                      : idx === 2
                        ? 'bg-[#FBCFE8]'
                        : 'bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-hud flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#1e293b] bg-white text-lg text-[#1e293b]">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-jua text-lg text-[#1e293b]">{p.name}</p>
                    {p.isAi && (
                      <span className="rounded bg-[#7C3AED] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        AI 친구
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-hud inline-flex items-center gap-1 text-2xl tabular-nums text-[#D97706]">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                  <span>{p.score}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-[220px] flex-1">
            <TogetherPlayground3D players={hostState.players} />
          </div>

          {/* 하단: 8종 게임 선택 패널 + 게임 시작! 버튼 */}
          <div className="toy-block flex shrink-0 flex-col gap-2.5 bg-white p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TOGETHER_GAMES.map((game) => {
                const selected = hostState.selectedGameId === game.id;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => handleSelectGame(game.id)}
                    className={`toy-block-hud h-11 truncate px-2.5 text-xs font-extrabold sm:text-sm ${
                      selected
                        ? `bg-gradient-to-b ${game.gradient} text-[#1e293b] ring-2 ring-[#1e293b]`
                        : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#FEF9C3]'
                    }`}
                  >
                    {game.shortTitle}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleHostStartGame}
              className="toy-block inline-flex h-14 w-full items-center justify-center gap-2 bg-gradient-to-b from-[#4ADE80] to-[#16A34A]"
            >
              <Play className="h-6 w-6 fill-white text-white" aria-hidden="true" />
              <span className="toy-block-title text-2xl text-white">
                게임 시작!
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
