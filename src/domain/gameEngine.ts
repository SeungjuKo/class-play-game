import { buildZepZonesForQuestion, createInitialArcadeState } from './arcadeEngine';
import type {
  BoardTile,
  GameState,
  GameType,
  QuestionItem,
  QuizSet,
  RoomOptions,
  RoomState,
  SoundEffectType,
  StudentId,
  StudentProfile,
} from './types';

const ALL_STUDENT_IDS: StudentId[] = ['s1', 's2', 's3'];

export const DEFAULT_ROOM_OPTIONS: RoomOptions = {
  arcadeDurationSec: 180,
  zepRoundDurationSec: 12,
  shuffleQuestions: false,
  untimedMode: false,
  autoReadTts: false,
};

/** 12칸 보물섬 보드게임 코스 */
export const BOARD_TILES: BoardTile[] = [
  { index: 0, label: '출발', kind: 'start' },
  { index: 1, label: '모래사장', kind: 'normal' },
  { index: 2, label: '점프 +1', kind: 'bonus', delta: 1 },
  { index: 3, label: '야자수 숲', kind: 'normal' },
  { index: 4, label: '다같이 만세!', kind: 'cheer' },
  { index: 5, label: '조개 해변', kind: 'normal' },
  { index: 6, label: '보물 +20점', kind: 'treasure', delta: 20 },
  { index: 7, label: '무지개 다리', kind: 'normal' },
  { index: 8, label: '점프 +1', kind: 'bonus', delta: 1 },
  { index: 9, label: '다같이 만세!', kind: 'cheer' },
  { index: 10, label: '보물 +20점', kind: 'treasure', delta: 20 },
  { index: 11, label: '도착', kind: 'goal' },
];

function createInitialScores(): Record<StudentId, number> {
  return { s1: 0, s2: 0, s3: 0 };
}

function createInitialGameState(
  questions: QuestionItem[],
  options: RoomOptions = DEFAULT_ROOM_OPTIONS,
): GameState {
  return {
    rocket: {
      altitude: 0,
      targetAltitude: 100,
      boostCount: 0,
      lastSuperBoost: false,
    },
    board: {
      positions: { s1: 0, s2: 0, s3: 0 },
      boardLength: BOARD_TILES.length,
      pendingRollIds: [],
      lastRoll: null,
    },
    cake: {
      layers: 0,
      targetLayers: Math.max(6, questions.length),
      pendingThrowIds: [],
      lastThrowerId: null,
    },
    jump: {
      poppedOptionIndex: null,
      recentJumps: [],
    },
    arcade: createInitialArcadeState(
      questions,
      options.arcadeDurationSec,
      options.zepRoundDurationSec,
    ),
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function nextSoundEvent(
  prev: RoomState['soundEvent'],
  type: SoundEffectType,
): { type: SoundEffectType; seq: number } {
  return { type, seq: (prev?.seq ?? 0) + 1 };
}

function getActiveStudentIds(state: RoomState): StudentId[] {
  if (state.connectedStudentIds.length > 0) {
    return state.connectedStudentIds;
  }
  if (state.students.length > 0) {
    return state.students.map((student) => student.id);
  }
  return ALL_STUDENT_IDS;
}

/**
 * 숫자 문자열 정규화 (공백 제거, 앞자리 0 정리, -0 -> 0)
 * 정수가 아니면 null 반환
 */
function normalizeIntegerString(raw: string): string | null {
  const compact = raw.replace(/\s+/g, '');
  if (!/^[+-]?\d+$/.test(compact)) {
    return null;
  }
  const num = Number(compact);
  if (!Number.isSafeInteger(num)) {
    return null;
  }
  return String(num === 0 ? 0 : num);
}

/**
 * 초등 1~2학년 입력 경계값(공백, 대소문자, 숫자 앞 0 등)을 안전하게 채점한다.
 */
export function checkAnswer(question: QuestionItem, submittedValue: string): boolean {
  const submitted = submittedValue.trim();
  const expected = question.correctAnswer.trim();

  if (submitted.length === 0 || expected.length === 0) {
    return false;
  }

  switch (question.type) {
    case 'ox':
      return submitted.toUpperCase() === expected.toUpperCase();

    case 'number': {
      const normalizedSubmitted = normalizeIntegerString(submitted);
      const normalizedExpected = normalizeIntegerString(expected);
      if (normalizedSubmitted === null || normalizedExpected === null) {
        return false;
      }
      return normalizedSubmitted === normalizedExpected;
    }

    case 'multiple':
    case 'image': {
      const normalizedSubmitted = normalizeIntegerString(submitted);
      const normalizedExpected = normalizeIntegerString(expected);
      if (normalizedSubmitted !== null && normalizedExpected !== null) {
        return normalizedSubmitted === normalizedExpected;
      }
      return submitted.toUpperCase() === expected.toUpperCase();
    }
  }
}

export function createInitialRoomState(params: {
  roomCode: string;
  gameType: GameType;
  students: StudentProfile[];
  quizSet: QuizSet;
}): RoomState {
  const options: RoomOptions = { ...DEFAULT_ROOM_OPTIONS };
  return {
    roomCode: params.roomCode,
    gameType: params.gameType,
    phase: 'lobby',
    paused: false,
    attentionFrozen: false,
    options,
    students: params.students,
    connectedStudentIds: [],
    quizSetId: params.quizSet.id,
    quizTitle: params.quizSet.title,
    questions: params.quizSet.questions,
    currentQuestionIndex: 0,
    answers: {},
    teamScore: 0,
    studentScores: createInitialScores(),
    studentCombos: createInitialScores(),
    feverActive: false,
    mistakeStats: {},
    gameState: createInitialGameState(params.quizSet.questions, options),
    soundEvent: null,
  };
}

export function togglePause(state: RoomState): RoomState {
  return {
    ...state,
    paused: !state.paused,
  };
}

export function connectStudent(state: RoomState, studentId: StudentId): RoomState {
  if (state.connectedStudentIds.includes(studentId)) {
    return state;
  }
  return {
    ...state,
    connectedStudentIds: [...state.connectedStudentIds, studentId],
  };
}

export function startGame(state: RoomState, options?: Partial<RoomOptions>): RoomState {
  const mergedOptions: RoomOptions = {
    ...DEFAULT_ROOM_OPTIONS,
    ...(state.options ?? {}),
    ...(options ?? {}),
  };

  if (state.questions.length === 0) {
    return {
      ...state,
      phase: 'finished',
      paused: false,
      attentionFrozen: false,
      options: mergedOptions,
      currentQuestionIndex: 0,
      answers: {},
      studentCombos: createInitialScores(),
      feverActive: false,
      mistakeStats: {},
      soundEvent: nextSoundEvent(state.soundEvent, 'finish'),
    };
  }

  const nextQuestions = mergedOptions.shuffleQuestions
    ? shuffleArray(state.questions)
    : state.questions;

  return {
    ...state,
    phase: 'question',
    paused: false,
    attentionFrozen: false,
    options: mergedOptions,
    questions: nextQuestions,
    currentQuestionIndex: 0,
    answers: {},
    teamScore: 0,
    studentScores: createInitialScores(),
    studentCombos: createInitialScores(),
    feverActive: false,
    mistakeStats: {},
    gameState: createInitialGameState(nextQuestions, mergedOptions),
    soundEvent: null,
  };
}

function resolveOptionIndex(question: QuestionItem, value: string): number {
  const trimmed = value.trim().toUpperCase();
  if (question.type === 'ox') {
    if (trimmed === 'O') return 0;
    if (trimmed === 'X') return 1;
    return -1;
  }
  if (question.type === 'multiple' || question.type === 'image') {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? -1 : parsed;
  }
  return 0;
}

export function submitStudentAnswer(
  state: RoomState,
  studentId: StudentId,
  value: string,
): RoomState {
  if (state.phase !== 'question' || state.paused || state.attentionFrozen) {
    return state;
  }

  const question = state.questions[state.currentQuestionIndex];
  if (!question) {
    return state;
  }

  const existing = state.answers[studentId];

  // 중복 제출 방지: 일반 게임은 1회 제출만 허용, jump 게임은 오답 시 재도전 허용
  if (state.gameType === 'jump') {
    if (existing?.isCorrect) {
      return state;
    }
  } else if (existing) {
    return state;
  }

  const isCorrect = checkAnswer(question, value);
  const nextAnswers: RoomState['answers'] = {
    ...state.answers,
    [studentId]: {
      value: value.trim(),
      isCorrect,
      answeredAt: Date.now(),
    },
  };

  const nextStudentScores: Record<StudentId, number> = {
    ...state.studentScores,
    [studentId]: state.studentScores[studentId] + (isCorrect ? 10 : 0),
  };
  const nextTeamScore = state.teamScore + (isCorrect ? 10 : 0);

  let nextSoundType: SoundEffectType = isCorrect ? 'correct' : 'wrong';
  let nextRocket = state.gameState.rocket;
  let nextBoard = state.gameState.board;
  let nextCake = state.gameState.cake;
  let nextJump = state.gameState.jump;

  if (state.gameType === 'rocket' && isCorrect) {
    const totalQuestions = Math.max(1, state.questions.length);
    const step = Math.max(
      4,
      Math.ceil(nextRocket.targetAltitude / (totalQuestions * ALL_STUDENT_IDS.length)),
    );
    let altitude = Math.min(nextRocket.targetAltitude, nextRocket.altitude + step);
    let boostCount = nextRocket.boostCount;
    let lastSuperBoost = false;

    const allThreeCorrect = ALL_STUDENT_IDS.every((id) => nextAnswers[id]?.isCorrect === true);
    if (allThreeCorrect) {
      altitude = Math.min(nextRocket.targetAltitude, altitude + 10);
      boostCount += 1;
      lastSuperBoost = true;
      nextSoundType = 'boost';
    }

    nextRocket = {
      ...nextRocket,
      altitude,
      boostCount,
      lastSuperBoost,
    };
  }

  if (state.gameType === 'board' && isCorrect) {
    const alreadyPending = nextBoard.pendingRollIds.includes(studentId);
    nextBoard = {
      ...nextBoard,
      pendingRollIds: alreadyPending
        ? nextBoard.pendingRollIds
        : [...nextBoard.pendingRollIds, studentId],
    };
  }

  if (state.gameType === 'cake' && isCorrect) {
    const alreadyPending = nextCake.pendingThrowIds.includes(studentId);
    nextCake = {
      ...nextCake,
      pendingThrowIds: alreadyPending
        ? nextCake.pendingThrowIds
        : [...nextCake.pendingThrowIds, studentId],
    };
  }

  if (state.gameType === 'jump') {
    const optionIndex = resolveOptionIndex(question, value);
    const lastSeq =
      nextJump.recentJumps.length > 0
        ? nextJump.recentJumps[nextJump.recentJumps.length - 1].seq
        : 0;
    const jumpAction = {
      studentId,
      optionIndex,
      isCorrect,
      seq: lastSeq + 1,
    };
    const recentJumps = [...nextJump.recentJumps, jumpAction].slice(-12);

    nextJump = {
      poppedOptionIndex: isCorrect
        ? optionIndex >= 0
          ? optionIndex
          : 0
        : nextJump.poppedOptionIndex,
      recentJumps,
    };

    if (isCorrect) {
      nextSoundType = 'pop';
    }
  }

  const activeIds = getActiveStudentIds(state);
  const allCompleted =
    state.gameType === 'jump'
      ? activeIds.every((id) => nextAnswers[id]?.isCorrect === true)
      : activeIds.every((id) => nextAnswers[id] !== undefined);

  let nextPhase: RoomState['phase'] = state.phase;
  if (allCompleted) {
    if (state.gameType === 'board' && nextBoard.pendingRollIds.length > 0) {
      nextPhase = 'action';
    } else if (state.gameType === 'cake' && nextCake.pendingThrowIds.length > 0) {
      nextPhase = 'action';
    } else {
      nextPhase = 'reveal';
    }
  }

  const prevStats = state.mistakeStats ?? {};
  const prevQuestionStat = prevStats[question.id] ?? { right: 0, wrong: 0 };
  const nextMistakeStats: Record<string, { wrong: number; right: number }> = {
    ...prevStats,
    [question.id]: {
      right: prevQuestionStat.right + (isCorrect ? 1 : 0),
      wrong: prevQuestionStat.wrong + (isCorrect ? 0 : 1),
    },
  };

  const prevCombos = state.studentCombos ?? createInitialScores();
  const nextStudentCombos: Record<StudentId, number> = {
    ...prevCombos,
    [studentId]: isCorrect ? prevCombos[studentId] + 1 : 0,
  };
  const nextFeverActive = ALL_STUDENT_IDS.some((id) => nextStudentCombos[id] >= 3);

  return {
    ...state,
    phase: nextPhase,
    answers: nextAnswers,
    teamScore: nextTeamScore,
    studentScores: nextStudentScores,
    studentCombos: nextStudentCombos,
    feverActive: nextFeverActive,
    mistakeStats: nextMistakeStats,
    gameState: {
      ...state.gameState,
      rocket: nextRocket,
      board: nextBoard,
      cake: nextCake,
      jump: nextJump,
    },
    soundEvent: nextSoundEvent(state.soundEvent, nextSoundType),
  };
}

export function triggerStudentAction(
  state: RoomState,
  studentId: StudentId,
  action: 'ROLL_DICE' | 'THROW_CAKE',
  fixedDice?: number,
): RoomState {
  if (state.phase !== 'action' && state.phase !== 'question') {
    return state;
  }

  if (action === 'ROLL_DICE') {
    if (state.gameType !== 'board') {
      return state;
    }
    if (!state.gameState.board.pendingRollIds.includes(studentId)) {
      return state;
    }

    const dice =
      fixedDice !== undefined
        ? Math.max(1, Math.min(3, Math.floor(fixedDice)))
        : Math.floor(Math.random() * 3) + 1;

    const maxIndex = Math.max(0, state.gameState.board.boardLength - 1);
    const currentPos = state.gameState.board.positions[studentId];
    const leaderPos = Math.max(
      ...ALL_STUDENT_IDS.map((id) => state.gameState.board.positions[id] ?? 0),
    );
    const hasCatchUpBoost = leaderPos - currentPos >= 3;
    const catchUpBonus = hasCatchUpBoost ? 1 : 0;
    let nextPos = Math.min(maxIndex, currentPos + dice + catchUpBonus);
    let nextTeamScore = state.teamScore;
    let tileEventText: string | null = null;

    const landedTile = BOARD_TILES[nextPos];
    if (landedTile) {
      switch (landedTile.kind) {
        case 'bonus': {
          const extra = landedTile.delta ?? 1;
          nextPos = Math.min(maxIndex, nextPos + extra);
          tileEventText = `점프! ${extra}칸 더 이동했어요!`;
          break;
        }
        case 'treasure': {
          const bonusScore = landedTile.delta ?? 20;
          nextTeamScore += bonusScore;
          tileEventText = `보물 발견! 팀 점수 +${bonusScore}점!`;
          break;
        }
        case 'cheer':
          tileEventText = '다 같이 만세!';
          break;
        case 'goal':
          tileEventText = '보물섬 도착! 축하해요!';
          break;
        default:
          tileEventText = null;
      }
    }

    const eventText =
      hasCatchUpBoost && tileEventText
        ? `추격 부스터 +1칸! ${tileEventText}`
        : hasCatchUpBoost
          ? '추격 부스터 +1칸!'
          : tileEventText;

    const remainingRollIds = state.gameState.board.pendingRollIds.filter(
      (id) => id !== studentId,
    );
    const nextPhase: RoomState['phase'] =
      state.phase === 'action' && remainingRollIds.length === 0 ? 'reveal' : state.phase;

    return {
      ...state,
      phase: nextPhase,
      teamScore: nextTeamScore,
      gameState: {
        ...state.gameState,
        board: {
          ...state.gameState.board,
          positions: {
            ...state.gameState.board.positions,
            [studentId]: nextPos,
          },
          pendingRollIds: remainingRollIds,
          lastRoll: {
            studentId,
            dice,
            eventText,
          },
        },
      },
      soundEvent: nextSoundEvent(state.soundEvent, 'dice'),
    };
  }

  // THROW_CAKE
  if (state.gameType !== 'cake') {
    return state;
  }
  if (!state.gameState.cake.pendingThrowIds.includes(studentId)) {
    return state;
  }

  const remainingThrowIds = state.gameState.cake.pendingThrowIds.filter(
    (id) => id !== studentId,
  );
  const nextPhase: RoomState['phase'] =
    state.phase === 'action' && remainingThrowIds.length === 0 ? 'reveal' : state.phase;

  return {
    ...state,
    phase: nextPhase,
    gameState: {
      ...state.gameState,
      cake: {
        ...state.gameState.cake,
        layers: state.gameState.cake.layers + 1,
        pendingThrowIds: remainingThrowIds,
        lastThrowerId: studentId,
      },
    },
    soundEvent: nextSoundEvent(state.soundEvent, 'cake'),
  };
}

/** 교사가 강제로 정답 공개 단계로 전환할 때 사용 */
export function revealQuestion(state: RoomState): RoomState {
  if (state.phase === 'lobby' || state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'reveal',
    gameState: {
      ...state.gameState,
      board: {
        ...state.gameState.board,
        pendingRollIds: [],
      },
      cake: {
        ...state.gameState.cake,
        pendingThrowIds: [],
        lastThrowerId: null,
      },
    },
  };
}

export function nextQuestion(state: RoomState): RoomState {
  if (state.phase === 'lobby' || state.phase === 'finished') {
    return state;
  }

  const nextIndex = state.currentQuestionIndex + 1;

  if (nextIndex >= state.questions.length) {
    return {
      ...state,
      phase: 'finished',
      answers: {},
      gameState: {
        ...state.gameState,
        rocket: {
          ...state.gameState.rocket,
          lastSuperBoost: false,
        },
        board: {
          ...state.gameState.board,
          pendingRollIds: [],
        },
        cake: {
          ...state.gameState.cake,
          pendingThrowIds: [],
        },
      },
      soundEvent: nextSoundEvent(state.soundEvent, 'finish'),
    };
  }

  const nextZepOx =
    state.gameType === 'zep-ox'
      ? (() => {
          const { zones, correctZoneIndex } = buildZepZonesForQuestion(state.questions[nextIndex]);
          return {
            ...state.gameState.arcade.zepOx,
            zones,
            correctZoneIndex,
            roundSecondsLeft: state.gameState.arcade.zepOx.roundDuration,
            eliminatedIds: [],
            roundSolved: false,
          };
        })()
      : state.gameState.arcade.zepOx;

  return {
    ...state,
    phase: 'question',
    currentQuestionIndex: nextIndex,
    answers: {},
    gameState: {
      ...state.gameState,
      rocket: {
        ...state.gameState.rocket,
        lastSuperBoost: false,
      },
      board: {
        ...state.gameState.board,
        pendingRollIds: [],
        lastRoll: null,
      },
      cake: {
        ...state.gameState.cake,
        pendingThrowIds: [],
        lastThrowerId: null,
      },
      jump: {
        poppedOptionIndex: null,
        recentJumps: [],
      },
      arcade: {
        ...state.gameState.arcade,
        zepOx: nextZepOx,
      },
    },
  };
}

export function resetGame(
  state: RoomState,
  newGameType?: GameType,
  newQuizSet?: QuizSet,
): RoomState {
  const nextGameType = newGameType ?? state.gameType;
  const nextQuestions = newQuizSet ? newQuizSet.questions : state.questions;

  const nextOptions = state.options ?? { ...DEFAULT_ROOM_OPTIONS };

  return {
    ...state,
    gameType: nextGameType,
    phase: 'lobby',
    paused: false,
    options: nextOptions,
    quizSetId: newQuizSet ? newQuizSet.id : state.quizSetId,
    quizTitle: newQuizSet ? newQuizSet.title : state.quizTitle,
    questions: nextQuestions,
    currentQuestionIndex: 0,
    answers: {},
    teamScore: 0,
    studentScores: createInitialScores(),
    studentCombos: createInitialScores(),
    feverActive: false,
    mistakeStats: {},
    gameState: createInitialGameState(nextQuestions, nextOptions),
    soundEvent: null,
  };
}
