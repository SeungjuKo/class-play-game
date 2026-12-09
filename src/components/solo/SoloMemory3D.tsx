import { useEffect, useRef, useState } from 'react';
import {
  playCollectSfx,
  playFeverStingerSfx,
  playSoundEffect,
  setBgmTempoMultiplier,
  startBgm,
  stopBgm,
} from '../../domain/sound';
import { ConfettiBurst } from '../ConfettiBurst';
import {
  createManagedTimerBag,
  triggerHaptic,
} from '../gameEngine/toyEngine3d';
import { StudentAvatar } from '../StudentAvatar';
import { SoloFeverBar } from './SoloFeverBar';
import { getDifficultyTuning, type SoloGameProps } from './soloDifficulty';
import { TouchGuideOverlay, useTouchFeedback } from './TouchGuideOverlay';

type TreasureKind = 'crown' | 'slime' | 'rocket' | 'sword' | 'shield' | 'whale';

interface MemoryCard {
  uid: number;
  kind: TreasureKind;
  label: string;
  accent: string;
  bg: string;
  flipped: boolean;
  matched: boolean;
}

const FEVER_COMBO_THRESHOLD = 3;
const BASE_MATCH_BONUS = 20;

const TREASURE_PAIRS: Array<{
  kind: TreasureKind;
  label: string;
  accent: string;
  bg: string;
}> = [
  { kind: 'crown', label: '황금 왕관', accent: '#CA8A04', bg: '#FEF9C3' },
  { kind: 'slime', label: '젤리 슬라임', accent: '#16A34A', bg: '#DCFCE7' },
  { kind: 'rocket', label: '우주 로켓', accent: '#D94826', bg: '#FFE4E6' },
  { kind: 'sword', label: '황금 검', accent: '#B45309', bg: '#FEF3C7' },
  { kind: 'shield', label: '별빛 방패', accent: '#2563EB', bg: '#DBEAFE' },
  { kind: 'whale', label: '황금 고래', accent: '#0284C7', bg: '#E0F2FE' },
];

function createShuffledDeck(): MemoryCard[] {
  const raw: MemoryCard[] = [];
  let uid = 0;
  for (const item of TREASURE_PAIRS) {
    raw.push({ ...item, uid: uid++, flipped: false, matched: false });
    raw.push({ ...item, uid: uid++, flipped: false, matched: false });
  }
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = raw[i];
    raw[i] = raw[j];
    raw[j] = tmp;
  }
  return raw;
}

function TreasureArtSvg({ kind }: { kind: TreasureKind }) {
  switch (kind) {
    case 'crown':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true">
          <path
            d="M10 46 L8 22 L22 32 L32 14 L42 32 L56 22 L54 46 Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <rect
            x="10"
            y="45"
            width="44"
            height="7"
            rx="2"
            fill="#EAB308"
            stroke="#18181B"
            strokeWidth="2.4"
          />
          <circle cx="32" cy="13" r="3.5" fill="#EF4444" stroke="#18181B" strokeWidth="2" />
          <circle cx="8" cy="21" r="3" fill="#3B82F6" stroke="#18181B" strokeWidth="2" />
          <circle cx="56" cy="21" r="3" fill="#22C55E" stroke="#18181B" strokeWidth="2" />
          <circle cx="32" cy="36" r="3" fill="#EF4444" stroke="#18181B" strokeWidth="1.8" />
        </svg>
      );
    case 'slime':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true">
          <path
            d="M32 10 C35 16 40 17 38 22 C49 23 55 32 55 43 C55 51 46 54 32 54 C18 54 9 51 9 43 C9 32 16 23 26 22 C24 17 29 15 32 10 Z"
            fill="#4ADE80"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <ellipse cx="22" cy="30" rx="5" ry="3" fill="#BBF7D0" transform="rotate(-20 22 30)" />
          <circle cx="23" cy="39" r="3.2" fill="#18181B" />
          <circle cx="41" cy="39" r="3.2" fill="#18181B" />
          <circle cx="24" cy="38" r="1.1" fill="#FFFFFF" />
          <circle cx="42" cy="38" r="1.1" fill="#FFFFFF" />
          <path
            d="M27 44 Q32 48 37 44"
            fill="none"
            stroke="#18181B"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true">
          <path
            d="M32 8 C42 16 44 28 42 42 L22 42 C20 28 22 16 32 8 Z"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M26 16 Q32 12 38 16 L39 20 L25 20 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2"
          />
          <path
            d="M22 34 L12 44 L22 44 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M42 34 L52 44 L42 44 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="30" r="5.5" fill="#38BDF8" stroke="#18181B" strokeWidth="2.3" />
          <path
            d="M26 43 L32 56 L38 43 Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'sword':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true">
          <path
            d="M48 10 L54 16 L28 42 L22 36 Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <line
            x1="46"
            y1="18"
            x2="28"
            y2="36"
            stroke="#FEF9C3"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M16 34 L30 48 L26 52 L12 38 Z"
            fill="#D94826"
            stroke="#18181B"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M19 45 L11 53 L15 57 L23 49 Z"
            fill="#78350F"
            stroke="#18181B"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="54" r="3" fill="#FACC15" stroke="#18181B" strokeWidth="2" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true">
          <path
            d="M32 9 L52 16 V32 C52 44 43 52 32 56 C21 52 12 44 12 32 V16 Z"
            fill="#3B82F6"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M32 15 L46 20 V31 C46 40 40 46 32 50 C24 46 18 40 18 31 V20 Z"
            fill="#60A5FA"
            stroke="#18181B"
            strokeWidth="1.8"
          />
          <polygon
            points="32,21 34.8,27.8 42,28.4 36.5,33 38.2,40 32,36.2 25.8,40 27.5,33 22,28.4 29.2,27.8"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'whale':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true">
          <path
            d="M10 38 C10 24 22 18 35 18 C45 18 52 24 53 33 L58 27 L57 38 L58 45 L51 41 C48 46 41 49 32 49 C19 49 10 45 10 38 Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M12 40 Q26 44 44 42" fill="none" stroke="#18181B" strokeWidth="2" />
          <circle cx="21" cy="31" r="2.8" fill="#18181B" />
          <circle cx="22" cy="30" r="1" fill="#FFFFFF" />
          <path
            d="M29 18 C29 11 24 10 22 13 M29 18 C29 11 34 10 36 13"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

/**
 * S5 · 3D 보물 카드 짝 맞추기 (시청각 주스 통일)
 * - 3D 나무 테이블 위 4×3(12장, 6쌍) 입체 회전 보물 카드
 * - 연속 짝 맞추기 시 상승 화음(playCollectSfx) + ConfettiBurst + 촉각 햅틱
 * - 3연속 매칭 달성 시 무지개 피버 진입 (매칭 보너스 x2 + playFeverStingerSfx)
 */
export function SoloMemory3D({ student, muted, difficulty = 'normal', onFinish }: SoloGameProps) {
  const tuning = getDifficultyTuning(difficulty);
  const [cards, setCards] = useState<MemoryCard[]>(() => createShuffledDeck());
  const [selectedUids, setSelectedUids] = useState<number[]>([]);
  const [moves, setMoves] = useState<number>(0);
  const [matchedPairs, setMatchedPairs] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [fever, setFever] = useState<boolean>(false);
  const [bonusScore, setBonusScore] = useState<number>(0);
  const [locked, setLocked] = useState<boolean>(false);
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [avatarBounce, setAvatarBounce] = useState<boolean>(false);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const { showGuide, ripples, spawnRipple } = useTouchFeedback(true);
  const [statusMsg, setStatusMsg] = useState<string>('보물 카드 2장을 뒤집어 짝을 찾아보세요!');

  const finishedRef = useRef<boolean>(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const timersRef = useRef<ReturnType<typeof createManagedTimerBag> | null>(null);

  useEffect(() => {
    startBgm('board', muted);
    return () => {
      setBgmTempoMultiplier(1.0);
      stopBgm();
    };
  }, [muted]);

  useEffect(() => {
    finishedRef.current = false;
    const timers = createManagedTimerBag();
    timersRef.current = timers;
    return () => {
      timers.clearAll();
      timersRef.current = null;
    };
  }, []);

  const handleCardClick = (uid: number) => {
    if (locked || finishedRef.current) return;
    const target = cards.find((c) => c.uid === uid);
    if (!target || target.flipped || target.matched) return;

    triggerHaptic('tap');
    playSoundEffect('pop', mutedRef.current);

    const nextCards = cards.map((c) =>
      c.uid === uid ? { ...c, flipped: true } : c,
    );
    const nextSelected = [...selectedUids, uid];
    setCards(nextCards);
    setSelectedUids(nextSelected);

    if (nextSelected.length < 2) {
      return;
    }

    const [firstUid, secondUid] = nextSelected;
    const first = nextCards.find((c) => c.uid === firstUid);
    const second = nextCards.find((c) => c.uid === secondUid);
    if (!first || !second) return;

    const nextMoves = moves + 1;
    setMoves(nextMoves);
    setLocked(true);

    if (first.kind === second.kind) {
      // 짝 맞춤 성공! 콤보 상승 화음 + 피버 x2 보너스 + 폭죽 + 햅틱
      const nextPairs = matchedPairs + 1;
      const nextCombo = combo + 1;
      const enteredFever = nextCombo >= FEVER_COMBO_THRESHOLD && !fever;
      const isNowFever = fever || enteredFever;
      const gainedBonus = BASE_MATCH_BONUS * (isNowFever ? 2 : 1);
      const nextBonusScore = bonusScore + gainedBonus;

      setMatchedPairs(nextPairs);
      setCombo(nextCombo);
      setBonusScore(nextBonusScore);
      setConfettiKey((k) => k + 1);
      setAvatarBounce(true);

      playCollectSfx(nextCombo, mutedRef.current);
      if (enteredFever) {
        setFever(true);
        playFeverStingerSfx(mutedRef.current);
        setBgmTempoMultiplier(1.15);
        triggerHaptic('fever');
        setStatusMsg(`무지개 피버 x2! ${first.label} 짝 발견! (+${gainedBonus}점)`);
      } else {
        triggerHaptic('collect');
        setStatusMsg(
          isNowFever
            ? `피버 보너스 x2! ${first.label} 짝 발견! (+${gainedBonus}점)`
            : `딩동댕! ${first.label} 짝을 찾았어요! (+${gainedBonus}점)`,
        );
      }

      timersRef.current?.setTimeout(() => {
        setCards((prev) =>
          prev.map((c) =>
            c.uid === firstUid || c.uid === secondUid
              ? { ...c, matched: true, flipped: true }
              : c,
          ),
        );
        setSelectedUids([]);
        setLocked(false);
        setAvatarBounce(false);

        if (nextPairs >= TREASURE_PAIRS.length && !finishedRef.current) {
          finishedRef.current = true;
          setBgmTempoMultiplier(1.0);
          const finalScore = Math.round(
            (Math.max(80, 300 - nextMoves * 10) + nextBonusScore) * tuning.scoreMult,
          );
          playSoundEffect('finish', mutedRef.current);
          timersRef.current?.setTimeout(() => {
            onFinishRef.current({
              score: finalScore,
              summary: `보물 6쌍 모두 발견! ${nextMoves}번 만에 완성 · ${finalScore}점`,
            });
          }, 600);
        }
      }, 380);
    } else {
      // 불일치 — 콤보/피버 초기화 후 다시 덮기
      setCombo(0);
      if (fever) {
        setFever(false);
        setBgmTempoMultiplier(1.0);
      }
      setStatusMsg('아쉬워요! 그림 위치를 잘 기억해 두세요.');
      timersRef.current?.setTimeout(() => {
        playSoundEffect('wrong', mutedRef.current);
        setCards((prev) =>
          prev.map((c) =>
            c.uid === firstUid || c.uid === secondUid
              ? { ...c, flipped: false }
              : c,
          ),
        );
        setSelectedUids([]);
        setLocked(false);
      }, 680);
    }
  };

  const currentEstimatedScore = Math.max(80, 300 - moves * 10) + bonusScore;

  return (
    <div
      className={`relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-[22px] border-[3px] border-[#1e293b] bg-[#E0F2FE] p-4 shadow-[0_6px_0_#1e293b] ${
        fever ? 'fever-rainbow-frame' : ''
      }`}
    >
      <ConfettiBurst triggerKey={confettiKey} />

      {/* 상단 HUD + 무지개 피버 게이지 */}
      <div className="flex flex-col items-center gap-2">
        <div className="grid w-full grid-cols-3 gap-2 rounded-2xl border-[3px] border-[#1e293b] bg-white px-3 py-2 text-center shadow-[0_4px_0_#1e293b]">
          <div>
            <p className="text-[11px] font-extrabold text-[#64748B]">찾은 보물</p>
            <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-[#FACC15]">
              {matchedPairs} / {TREASURE_PAIRS.length}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold text-[#64748B]">시도 횟수</p>
            <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-white">
              {moves}회
            </p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold text-[#64748B]">현재 점수</p>
            <p className="font-hud game-text-3d-sm text-2xl tabular-nums text-[#4ADE80]">
              {currentEstimatedScore}
            </p>
          </div>
        </div>
        <SoloFeverBar
          combo={combo}
          threshold={FEVER_COMBO_THRESHOLD}
          feverActive={fever}
        />
      </div>

      {/* 본문: 내 3D 아바타 응원석 + 3D 나무 테이블 위 4×3 보물 카드 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[210px_1fr]">
        {/* 내 3D 캐릭터 응원 패널 */}
        <div className="flex flex-row items-center justify-between gap-3 rounded-2xl border-[3px] border-[#1e293b] bg-white p-3 shadow-[0_5px_0_#1e293b] lg:flex-col lg:justify-center lg:p-4 lg:text-center">
          <div
            className={`transition-transform duration-300 ${
              avatarBounce ? '-translate-y-3 scale-110' : ''
            }`}
          >
            <StudentAvatar student={student} size={86} hideShadow />
          </div>
          <div className="min-w-0 flex-1 lg:flex-none">
            <div className="flex items-center gap-2 lg:justify-center">
              <span className="font-hud game-text-3d-sm text-lg text-white">
                {student.name}
              </span>
            </div>
            <p
              key={statusMsg}
              className="animate-pop-in mt-1.5 text-xs font-extrabold leading-snug text-[#1e293b]"
            >
              {statusMsg}
            </p>
          </div>
        </div>

        {/* 3D 나무 테이블 보드 */}
        <div
          ref={boardRef}
          className="relative flex flex-1 flex-col justify-center rounded-[20px] border-[3px] border-[#1e293b] bg-[#C89B6E] p-3 touch-none select-none sm:p-5"
          style={{
            boxShadow: 'inset 0 6px 0 #DFB88C, inset 0 -6px 0 #9A6B40',
            touchAction: 'none',
            userSelect: 'none',
          }}
        >
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3">
            {cards.map((card) => {
              const isFaceUp = card.flipped || card.matched;
              return (
                <button
                  key={card.uid}
                  type="button"
                  onPointerDown={(e) => {
                    spawnRipple(e.clientX, e.clientY, boardRef.current);
                  }}
                  onClick={() => handleCardClick(card.uid)}
                  disabled={locked || isFaceUp}
                  aria-label={isFaceUp ? `${card.label} 카드` : '뒤집힌 보물 카드'}
                  className="group relative aspect-[3/4] w-full cursor-pointer select-none focus:outline-none disabled:cursor-default"
                  style={{ perspective: '900px' }}
                >
                  <div
                    className="relative h-full w-full transition-transform duration-500"
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: isFaceUp ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    }}
                  >
                    {/* 카드 뒷면 */}
                    <div
                      className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#8C4A27] p-2"
                      style={{
                        backfaceVisibility: 'hidden',
                        boxShadow: '0 4px 0 #451A03',
                      }}
                    >
                      <div className="flex h-full w-full flex-col items-center justify-center rounded-lg border border-[#FDE68A]/70 bg-[#A1562D]">
                        <svg
                          viewBox="0 0 40 40"
                          className="h-8 w-8 sm:h-10 sm:w-10"
                          aria-hidden="true"
                        >
                          <polygon
                            points="20,4 24.5,14.5 36,16 27.5,23.5 30,35 20,29 10,35 12.5,23.5 4,16 15.5,14.5"
                            fill="#FACC15"
                            stroke="#18181B"
                            strokeWidth="2"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span className="mt-1 text-[10px] font-extrabold tracking-widest text-[#FEF3C7]">
                          TREASURE
                        </span>
                      </div>
                    </div>

                    {/* 카드 앞면 */}
                    <div
                      className={`absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 ${
                        card.matched
                          ? 'border-[#16A34A] ring-2 ring-[#4ADE80]'
                          : 'border-[#18181B]'
                      }`}
                      style={{
                        backfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                        backgroundColor: card.bg,
                        boxShadow: '0 4px 0 #57534E',
                      }}
                    >
                      <TreasureArtSvg kind={card.kind} />
                      <span
                        className="text-center text-[11px] font-extrabold leading-tight sm:text-xs"
                        style={{ color: card.accent }}
                      >
                        {card.label}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <TouchGuideOverlay
            visible={showGuide}
            mode="tap"
            label="보물 카드를 톡톡 뒤집어요!"
            ripples={ripples}
          />
        </div>
      </div>
    </div>
  );
}
