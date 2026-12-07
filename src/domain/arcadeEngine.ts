import type {
  ArcadeGameType,
  ArcadeState,
  FishCatchRecord,
  FishRarity,
  GameType,
  GoldChestOption,
  GoldChestRewardKind,
  QuestionItem,
  RoomState,
  SkyPlatform,
  SoundEffectType,
  StudentId,
  ZepZoneOption,
} from './types';

const ALL_STUDENT_IDS: StudentId[] = ['s1', 's2', 's3'];
const DEFAULT_ZEP_ROUND_DURATION = 12;
const SKY_JUMP_MAX_LEVEL = 25;
const SKY_JUMP_TARGET_HEIGHT = 20;

export function isArcadeGameType(gameType: GameType): gameType is ArcadeGameType {
  return (
    gameType === 'gold-quest' ||
    gameType === 'fishing' ||
    gameType === 'sky-jump' ||
    gameType === 'zep-ox'
  );
}

export function isSelfPacedArcade(gameType: GameType): boolean {
  return gameType === 'gold-quest' || gameType === 'fishing' || gameType === 'sky-jump';
}

function nextSoundEvent(
  prev: RoomState['soundEvent'],
  type: SoundEffectType,
): { type: SoundEffectType; seq: number } {
  return { type, seq: (prev?.seq ?? 0) + 1 };
}

function getStudentName(state: RoomState, studentId: StudentId): string {
  const found = state.students.find((s) => s.id === studentId);
  return found ? found.name : studentId;
}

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

function isAnswerCorrect(question: QuestionItem, submittedValue: string): boolean {
  const submitted = submittedValue.trim();
  const expected = question.correctAnswer.trim();

  if (submitted.length === 0 || expected.length === 0) {
    return false;
  }

  switch (question.type) {
    case 'ox':
      return submitted.toUpperCase() === expected.toUpperCase();
    case 'number': {
      const a = normalizeIntegerString(submitted);
      const b = normalizeIntegerString(expected);
      return a !== null && b !== null && a === b;
    }
    case 'multiple':
    case 'image': {
      const a = normalizeIntegerString(submitted);
      const b = normalizeIntegerString(expected);
      if (a !== null && b !== null) {
        return a === b;
      }
      return submitted.toUpperCase() === expected.toUpperCase();
    }
  }
}

/**
 * ZEP OX/사지선다 아레나용 구역(2~4구역)과 정답 구역 인덱스를 생성한다.
 * 숫자 입력 문항은 정답 + 가까운 오답 3개(중복 없음, 음수 없음)로 4구역을 자동 생성한다.
 */
export function buildZepZonesForQuestion(question?: QuestionItem): {
  zones: ZepZoneOption[];
  correctZoneIndex: number;
} {
  if (!question) {
    return {
      zones: [
        { index: 0, label: 'O', value: 'O' },
        { index: 1, label: 'X', value: 'X' },
      ],
      correctZoneIndex: 0,
    };
  }

  if (question.type === 'ox') {
    const correctZoneIndex = question.correctAnswer.trim().toUpperCase() === 'X' ? 1 : 0;
    return {
      zones: [
        { index: 0, label: 'O', value: 'O' },
        { index: 1, label: 'X', value: 'X' },
      ],
      correctZoneIndex,
    };
  }

  if (question.type === 'multiple' || question.type === 'image') {
    const rawOptions = question.options.slice(0, 4);
    const safeOptions = rawOptions.length >= 2 ? rawOptions : ['1', '2'];
    const parsedCorrect = Number.parseInt(question.correctAnswer.trim(), 10);
    const correctZoneIndex = Number.isNaN(parsedCorrect)
      ? 0
      : Math.max(0, Math.min(safeOptions.length - 1, parsedCorrect));

    return {
      zones: safeOptions.map((label, index) => ({
        index,
        label,
        value: String(index),
      })),
      correctZoneIndex,
    };
  }

  // number 유형: 정답 + 가까운 오답 3개(중복 없음, 음수 없음)
  const parsed = Number.parseInt(question.correctAnswer.trim(), 10);
  const answerNum = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
  const offsets = [1, -1, 2, -2, 3, -3, 4, 5, 6, 10];
  const candidates: number[] = [answerNum];

  for (const offset of offsets) {
    if (candidates.length >= 4) break;
    const nextVal = answerNum + offset;
    if (nextVal >= 0 && !candidates.includes(nextVal)) {
      candidates.push(nextVal);
    }
  }

  // 정렬 후 문항 id 기반 회전으로 정답 위치를 골고루 분산 (결정적 동작)
  candidates.sort((a, b) => a - b);
  let hash = 0;
  for (let i = 0; i < question.id.length; i += 1) {
    hash = (hash * 31 + question.id.charCodeAt(i)) % 997;
  }
  const shift = hash % candidates.length;
  const rotated = [...candidates.slice(shift), ...candidates.slice(0, shift)];

  const correctZoneIndex = rotated.indexOf(answerNum);
  return {
    zones: rotated.map((num, index) => ({
      index,
      label: String(num),
      value: String(num),
    })),
    correctZoneIndex: correctZoneIndex >= 0 ? correctZoneIndex : 0,
  };
}

function createSkyPlatforms(): SkyPlatform[] {
  const platforms: SkyPlatform[] = [];
  for (let level = 0; level <= SKY_JUMP_MAX_LEVEL; level += 1) {
    if (level === 0) {
      platforms.push({ level: 0, safeLane: 1, kind: 'normal' });
      continue;
    }
    const safeLane = ((level * 2 + 1) % 3) as 0 | 1 | 2;
    const kind: SkyPlatform['kind'] =
      level % 4 === 0 ? 'spring' : level % 3 === 0 ? 'cloud' : 'normal';
    platforms.push({ level, safeLane, kind });
  }
  return platforms;
}

export function createInitialArcadeState(
  questions: QuestionItem[],
  durationSec = 180,
  zepRoundDuration = DEFAULT_ZEP_ROUND_DURATION,
): ArcadeState {
  const safeDuration = Math.max(30, Math.floor(durationSec));
  const safeZepDuration = Math.max(5, Math.floor(zepRoundDuration));
  const { zones, correctZoneIndex } = buildZepZonesForQuestion(questions[0]);

  return {
    timeLeftSec: safeDuration,
    durationSec: safeDuration,
    goldQuest: {
      gold: { s1: 0, s2: 0, s3: 0 },
      questionIndex: { s1: 0, s2: 0, s3: 0 },
      pendingChests: {},
      lastEvent: null,
    },
    fishing: {
      totalWeight: { s1: 0, s2: 0, s3: 0 },
      rodLevel: { s1: 1, s2: 1, s3: 1 },
      catchCount: { s1: 0, s2: 0, s3: 0 },
      questionIndex: { s1: 0, s2: 0, s3: 0 },
      pendingCasts: { s1: 0, s2: 0, s3: 0 },
      lastCatch: null,
    },
    skyJump: {
      height: { s1: 0, s2: 0, s3: 0 },
      lane: { s1: 1, s2: 1, s3: 1 },
      energy: { s1: 0, s2: 0, s3: 0 },
      questionIndex: { s1: 0, s2: 0, s3: 0 },
      targetHeight: SKY_JUMP_TARGET_HEIGHT,
      platforms: createSkyPlatforms(),
      lastAction: null,
    },
    zepOx: {
      positions: {
        s1: { x: 35, y: 50 },
        s2: { x: 50, y: 50 },
        s3: { x: 65, y: 50 },
      },
      zones,
      correctZoneIndex,
      roundSecondsLeft: safeZepDuration,
      roundDuration: safeZepDuration,
      eliminatedIds: [],
      roundSolved: false,
    },
  };
}

const GOLD_CHEST_CATALOG: Record<GoldChestRewardKind, string> = {
  'gold-20': '금화 +20',
  'gold-40': '금화 +40',
  'gold-60': '금화 +60',
  double: '내 금화 2배!',
  swap: '1등과 금화 바꾸기!',
  'take-20': '금화 20% 가져오기!',
  'gift-all': '모두에게 +15 선물!',
};

function generateThreeGoldChests(): GoldChestOption[] {
  const goldPool: GoldChestRewardKind[] = ['gold-20', 'gold-40', 'gold-60'];
  const eventPool: GoldChestRewardKind[] = ['double', 'swap', 'take-20', 'gift-all'];

  const pickRandom = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  const firstGold = pickRandom(goldPool);
  const firstEvent = pickRandom(eventPool);
  const combinedRemaining = [...goldPool, ...eventPool].filter(
    (kind) => kind !== firstGold && kind !== firstEvent,
  );
  const third = pickRandom(combinedRemaining);

  const selected = [firstGold, firstEvent, third];
  // 3개 상자 위치 섞기
  for (let i = selected.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [selected[i], selected[j]] = [selected[j], selected[i]];
  }

  return selected.map((kind) => ({
    kind,
    label: GOLD_CHEST_CATALOG[kind],
  }));
}

function updateStatsAndCombo(
  state: RoomState,
  questionId: string,
  studentId: StudentId,
  isCorrect: boolean,
): {
  mistakeStats: Record<string, { wrong: number; right: number }>;
  studentCombos: Record<StudentId, number>;
  feverActive: boolean;
} {
  const prevStats = state.mistakeStats ?? {};
  const prevEntry = prevStats[questionId] ?? { right: 0, wrong: 0 };
  const mistakeStats: Record<string, { wrong: number; right: number }> = {
    ...prevStats,
    [questionId]: {
      right: prevEntry.right + (isCorrect ? 1 : 0),
      wrong: prevEntry.wrong + (isCorrect ? 0 : 1),
    },
  };

  const prevCombos = state.studentCombos ?? { s1: 0, s2: 0, s3: 0 };
  const studentCombos: Record<StudentId, number> = {
    ...prevCombos,
    [studentId]: isCorrect ? prevCombos[studentId] + 1 : 0,
  };

  const hasThreeCombo = ALL_STUDENT_IDS.some((id) => studentCombos[id] >= 3);
  const lowTimeFever =
    isSelfPacedArcade(state.gameType) &&
    !state.options?.untimedMode &&
    state.gameState.arcade.timeLeftSec <= 30;

  return {
    mistakeStats,
    studentCombos,
    feverActive: hasThreeCombo || lowTimeFever,
  };
}

/**
 * 자기주도 아케이드 3종(gold-quest, fishing, sky-jump)의 개인 문항 제출 처리
 */
export function handleArcadeAnswer(
  state: RoomState,
  studentId: StudentId,
  value: string,
): RoomState {
  if (state.phase !== 'question' || state.paused || state.questions.length === 0) {
    return state;
  }

  const arcade = state.gameState.arcade;

  if (state.gameType === 'gold-quest') {
    // 아직 열지 않은 보물상자가 있으면 상자 선택을 먼저 하도록 유지
    if (arcade.goldQuest.pendingChests[studentId]) {
      return state;
    }

    const currentIdx = arcade.goldQuest.questionIndex[studentId] % state.questions.length;
    const question = state.questions[currentIdx];
    const isCorrect = isAnswerCorrect(question, value);
    const nextIdx = (currentIdx + 1) % state.questions.length;
    const statsUpdate = updateStatsAndCombo(state, question.id, studentId, isCorrect);

    const nextPendingChests = { ...arcade.goldQuest.pendingChests };
    if (isCorrect) {
      nextPendingChests[studentId] = generateThreeGoldChests();
    }

    return {
      ...state,
      ...statsUpdate,
      gameState: {
        ...state.gameState,
        arcade: {
          ...arcade,
          goldQuest: {
            ...arcade.goldQuest,
            questionIndex: {
              ...arcade.goldQuest.questionIndex,
              [studentId]: nextIdx,
            },
            pendingChests: nextPendingChests,
          },
        },
      },
      soundEvent: nextSoundEvent(state.soundEvent, isCorrect ? 'correct' : 'wrong'),
    };
  }

  if (state.gameType === 'fishing') {
    const currentIdx = arcade.fishing.questionIndex[studentId] % state.questions.length;
    const question = state.questions[currentIdx];
    const isCorrect = isAnswerCorrect(question, value);
    const nextIdx = (currentIdx + 1) % state.questions.length;
    const statsUpdate = updateStatsAndCombo(state, question.id, studentId, isCorrect);

    return {
      ...state,
      ...statsUpdate,
      gameState: {
        ...state.gameState,
        arcade: {
          ...arcade,
          fishing: {
            ...arcade.fishing,
            questionIndex: {
              ...arcade.fishing.questionIndex,
              [studentId]: nextIdx,
            },
            pendingCasts: {
              ...arcade.fishing.pendingCasts,
              [studentId]: arcade.fishing.pendingCasts[studentId] + (isCorrect ? 1 : 0),
            },
          },
        },
      },
      soundEvent: nextSoundEvent(state.soundEvent, isCorrect ? 'correct' : 'wrong'),
    };
  }

  if (state.gameType === 'sky-jump') {
    const currentIdx = arcade.skyJump.questionIndex[studentId] % state.questions.length;
    const question = state.questions[currentIdx];
    const isCorrect = isAnswerCorrect(question, value);
    const nextIdx = (currentIdx + 1) % state.questions.length;
    const statsUpdate = updateStatsAndCombo(state, question.id, studentId, isCorrect);

    return {
      ...state,
      ...statsUpdate,
      gameState: {
        ...state.gameState,
        arcade: {
          ...arcade,
          skyJump: {
            ...arcade.skyJump,
            questionIndex: {
              ...arcade.skyJump.questionIndex,
              [studentId]: nextIdx,
            },
            energy: {
              ...arcade.skyJump.energy,
              [studentId]: arcade.skyJump.energy[studentId] + (isCorrect ? 3 : 0),
            },
          },
        },
      },
      soundEvent: nextSoundEvent(state.soundEvent, isCorrect ? 'correct' : 'wrong'),
    };
  }

  return state;
}

/**
 * 황금 보물상자 선택 보상 처리 (0원 몰수 없이 유쾌한 역전 이벤트)
 */
export function handleGoldPickChest(
  state: RoomState,
  studentId: StudentId,
  chestIndex: number,
): RoomState {
  if (state.phase !== 'question' || state.gameType !== 'gold-quest') {
    return state;
  }

  const goldQuest = state.gameState.arcade.goldQuest;
  const chests = goldQuest.pendingChests[studentId];
  if (!chests || chestIndex < 0 || chestIndex >= chests.length) {
    return state;
  }

  const chosen = chests[chestIndex];
  const nextGold: Record<StudentId, number> = { ...goldQuest.gold };
  const playerName = getStudentName(state, studentId);
  let eventText = '';

  const otherIds = ALL_STUDENT_IDS.filter((id) => id !== studentId);
  const topOtherId = otherIds.reduce((best, id) =>
    nextGold[id] > nextGold[best] ? id : best,
  );

  switch (chosen.kind) {
    case 'gold-20':
      nextGold[studentId] += 20;
      eventText = `${playerName} 친구가 금화 20개를 얻었어요!`;
      break;

    case 'gold-40':
      nextGold[studentId] += 40;
      eventText = `${playerName} 친구가 금화 40개를 얻었어요!`;
      break;

    case 'gold-60':
      nextGold[studentId] += 60;
      eventText = `${playerName} 친구가 대박 금화 60개를 얻었어요!`;
      break;

    case 'double':
      if (nextGold[studentId] === 0) {
        nextGold[studentId] += 30;
        eventText = `${playerName} 친구가 첫 보너스 금화 30개를 얻었어요!`;
      } else {
        nextGold[studentId] *= 2;
        eventText = `${playerName} 친구의 금화가 2배가 되었어요!`;
      }
      break;

    case 'swap':
      if (nextGold[topOtherId] > nextGold[studentId]) {
        const otherName = getStudentName(state, topOtherId);
        const temp = nextGold[studentId];
        nextGold[studentId] = nextGold[topOtherId];
        nextGold[topOtherId] = temp;
        eventText = `${playerName} 친구와 ${otherName} 친구의 금화가 바뀌었어요!`;
      } else {
        nextGold[studentId] += 30;
        eventText = `1등 ${playerName} 친구가 수호 보너스 +30 금화를 얻었어요!`;
      }
      break;

    case 'take-20': {
      const targetGold = nextGold[topOtherId];
      if (targetGold > 0) {
        const otherName = getStudentName(state, topOtherId);
        const taken = Math.min(targetGold, Math.max(10, Math.round(targetGold * 0.2)));
        nextGold[topOtherId] = Math.max(0, targetGold - taken);
        nextGold[studentId] += taken;
        eventText = `${playerName} 친구가 ${otherName} 친구에게서 금화 ${taken}개를 가져왔어요!`;
      } else {
        nextGold[studentId] += 20;
        eventText = `${playerName} 친구가 숨겨진 보물 금화 20개를 발견했어요!`;
      }
      break;
    }

    case 'gift-all':
      for (const id of ALL_STUDENT_IDS) {
        nextGold[id] += 15;
      }
      eventText = `${playerName} 친구가 우리반 모두에게 금화 15개씩 선물했어요!`;
      break;
  }

  const nextPendingChests = { ...goldQuest.pendingChests };
  delete nextPendingChests[studentId];

  const nextTeamScore = nextGold.s1 + nextGold.s2 + nextGold.s3;
  const nextEventId = (goldQuest.lastEvent?.id ?? 0) + 1;

  return {
    ...state,
    studentScores: { ...nextGold },
    teamScore: nextTeamScore,
    gameState: {
      ...state.gameState,
      arcade: {
        ...state.gameState.arcade,
        goldQuest: {
          ...goldQuest,
          gold: nextGold,
          pendingChests: nextPendingChests,
          lastEvent: {
            id: nextEventId,
            studentId,
            text: eventText,
            highlight: true,
          },
        },
      },
    },
    soundEvent: nextSoundEvent(state.soundEvent, 'boost'),
  };
}

interface FishSpec {
  fishKind: FishCatchRecord['fishKind'];
  fishName: string;
  weightKg: number;
  rarity: FishRarity;
}

function decideFish(rodLevel: number, timingBonus: boolean, fixedRoll?: number): FishSpec {
  const baseRoll =
    fixedRoll !== undefined ? Math.max(0, Math.min(0.999, fixedRoll)) : Math.random();
  const boostedRoll = Math.min(
    0.999,
    baseRoll + (rodLevel - 1) * 0.08 + (timingBonus ? 0.14 : 0),
  );

  if (!timingBonus && boostedRoll < 0.08) {
    return { fishKind: 'boot', fishName: '낡은 장화', weightKg: 2, rarity: 'boot' };
  }
  if (boostedRoll < 0.35) {
    return { fishKind: 'goldfish', fishName: '황금붕어', weightKg: 5, rarity: 'common' };
  }
  if (boostedRoll < 0.62) {
    return { fishKind: 'trout', fishName: '무지개송어', weightKg: 12, rarity: 'common' };
  }
  if (boostedRoll < 0.8) {
    return { fishKind: 'octopus', fishName: '대왕문어', weightKg: 25, rarity: 'rare' };
  }
  if (boostedRoll < 0.93) {
    return { fishKind: 'shark', fishName: '아기상어', weightKg: 45, rarity: 'epic' };
  }
  return { fishKind: 'whale', fishName: '전설의 고래', weightKg: 80, rarity: 'legendary' };
}

/**
 * 낚시왕 아케이드: 낚싯대 던지기 & 물고기 낚기 처리
 */
export function handleFishCatch(
  state: RoomState,
  studentId: StudentId,
  timingBonus: boolean,
  fixedRoll?: number,
): RoomState {
  if (state.phase !== 'question' || state.gameType !== 'fishing') {
    return state;
  }

  const fishing = state.gameState.arcade.fishing;
  if (fishing.pendingCasts[studentId] <= 0) {
    return state;
  }

  const currentRodLevel = fishing.rodLevel[studentId];
  const fish = decideFish(currentRodLevel, timingBonus, fixedRoll);

  const nextTotalWeight: Record<StudentId, number> = {
    ...fishing.totalWeight,
    [studentId]: fishing.totalWeight[studentId] + fish.weightKg,
  };
  const nextCatchCount = fishing.catchCount[studentId] + 1;
  const nextRodLevel = Math.min(3, 1 + Math.floor(nextCatchCount / 3));
  const nextCatchId = (fishing.lastCatch?.id ?? 0) + 1;
  const nextTeamScore = nextTotalWeight.s1 + nextTotalWeight.s2 + nextTotalWeight.s3;
  const soundType: SoundEffectType =
    fish.rarity === 'epic' || fish.rarity === 'legendary' ? 'boost' : 'pop';

  return {
    ...state,
    studentScores: { ...nextTotalWeight },
    teamScore: nextTeamScore,
    gameState: {
      ...state.gameState,
      arcade: {
        ...state.gameState.arcade,
        fishing: {
          ...fishing,
          totalWeight: nextTotalWeight,
          catchCount: {
            ...fishing.catchCount,
            [studentId]: nextCatchCount,
          },
          rodLevel: {
            ...fishing.rodLevel,
            [studentId]: nextRodLevel,
          },
          pendingCasts: {
            ...fishing.pendingCasts,
            [studentId]: fishing.pendingCasts[studentId] - 1,
          },
          lastCatch: {
            id: nextCatchId,
            studentId,
            fishName: fish.fishName,
            fishKind: fish.fishKind,
            weightKg: fish.weightKg,
            rarity: fish.rarity,
          },
        },
      },
    },
    soundEvent: nextSoundEvent(state.soundEvent, soundType),
  };
}

/**
 * 하늘 계단 점프 아케이드: 에너지 1 소모하여 발판 점프
 */
export function handleSkyJump(
  state: RoomState,
  studentId: StudentId,
  lane: 0 | 1 | 2,
): RoomState {
  if (state.phase !== 'question' || state.gameType !== 'sky-jump') {
    return state;
  }

  const skyJump = state.gameState.arcade.skyJump;
  if (skyJump.energy[studentId] <= 0) {
    return state;
  }

  const currentHeight = skyJump.height[studentId];
  const maxLevel = skyJump.platforms.length - 1;
  const targetPlatformIndex = Math.min(maxLevel, currentHeight + 1);
  const nextPlatform = skyJump.platforms[targetPlatformIndex];

  let nextHeight = currentHeight;
  let delta = 0;
  let actionKind: 'jump' | 'spring' | 'slip' = 'jump';

  if (nextPlatform && lane === nextPlatform.safeLane) {
    if (nextPlatform.kind === 'spring') {
      nextHeight = Math.min(maxLevel, currentHeight + 2);
      delta = nextHeight - currentHeight;
      actionKind = 'spring';
    } else {
      nextHeight = Math.min(maxLevel, currentHeight + 1);
      delta = nextHeight - currentHeight;
      actionKind = 'jump';
    }
  } else {
    nextHeight = Math.max(0, currentHeight - 1);
    delta = nextHeight - currentHeight;
    actionKind = 'slip';
  }

  const nextHeights: Record<StudentId, number> = {
    ...skyJump.height,
    [studentId]: nextHeight,
  };
  const nextStudentScores: Record<StudentId, number> = {
    s1: nextHeights.s1 * 10,
    s2: nextHeights.s2 * 10,
    s3: nextHeights.s3 * 10,
  };
  const nextTeamScore = nextStudentScores.s1 + nextStudentScores.s2 + nextStudentScores.s3;
  const nextActionId = (skyJump.lastAction?.id ?? 0) + 1;

  let soundType: SoundEffectType = 'pop';
  if (nextHeight >= skyJump.targetHeight || actionKind === 'spring') {
    soundType = 'boost';
  } else if (actionKind === 'slip') {
    soundType = 'wrong';
  }

  return {
    ...state,
    studentScores: nextStudentScores,
    teamScore: nextTeamScore,
    gameState: {
      ...state.gameState,
      arcade: {
        ...state.gameState.arcade,
        skyJump: {
          ...skyJump,
          height: nextHeights,
          lane: {
            ...skyJump.lane,
            [studentId]: lane,
          },
          energy: {
            ...skyJump.energy,
            [studentId]: skyJump.energy[studentId] - 1,
          },
          lastAction: {
            id: nextActionId,
            studentId,
            delta,
            kind: actionKind,
          },
        },
      },
    },
    soundEvent: nextSoundEvent(state.soundEvent, soundType),
  };
}

/**
 * ZEP OX 아레나: 캐릭터 자유 이동 (6~94% 범위 클램핑)
 */
export function handleZepMove(
  state: RoomState,
  studentId: StudentId,
  x: number,
  y: number,
): RoomState {
  if (state.phase !== 'question' || state.gameType !== 'zep-ox') {
    return state;
  }

  const clampedX = Math.max(6, Math.min(94, x));
  const clampedY = Math.max(6, Math.min(94, y));

  return {
    ...state,
    gameState: {
      ...state.gameState,
      arcade: {
        ...state.gameState.arcade,
        zepOx: {
          ...state.gameState.arcade.zepOx,
          positions: {
            ...state.gameState.arcade.zepOx.positions,
            [studentId]: { x: clampedX, y: clampedY },
          },
        },
      },
    },
  };
}

function resolveZepZoneIndex(zoneCount: number, x: number, y: number): number {
  if (zoneCount <= 2) {
    return x < 50 ? 0 : 1;
  }
  if (zoneCount === 3) {
    if (x < 33.3) return 0;
    if (x < 66.6) return 1;
    return 2;
  }
  // 4구역 (2x2 사분면): 좌상 0, 우상 1, 좌하 2, 우하 3
  if (y < 50) {
    return x < 50 ? 0 : 1;
  }
  return x < 50 ? 2 : 3;
}

/**
 * ZEP OX 라운드 정산: 위치 기반 구역 판정 → 정답자 +20점, 오답자 eliminatedIds 추가
 */
export function resolveZepOxRound(state: RoomState): RoomState {
  if (state.gameType !== 'zep-ox') {
    return state;
  }

  const zepOx = state.gameState.arcade.zepOx;
  if (zepOx.roundSolved) {
    return state;
  }

  const activeIds =
    state.connectedStudentIds.length > 0 ? state.connectedStudentIds : ALL_STUDENT_IDS;

  const nextScores: Record<StudentId, number> = { ...state.studentScores };
  const nextCombos: Record<StudentId, number> = {
    ...(state.studentCombos ?? { s1: 0, s2: 0, s3: 0 }),
  };
  let nextTeamScore = state.teamScore;
  const eliminatedIds: StudentId[] = [];
  let correctCount = 0;
  let wrongCount = 0;

  for (const id of activeIds) {
    const pos = zepOx.positions[id];
    const zoneIndex = resolveZepZoneIndex(zepOx.zones.length, pos.x, pos.y);
    if (zoneIndex === zepOx.correctZoneIndex) {
      nextScores[id] += 20;
      nextTeamScore += 20;
      nextCombos[id] += 1;
      correctCount += 1;
    } else {
      nextCombos[id] = 0;
      eliminatedIds.push(id);
      wrongCount += 1;
    }
  }

  const currentQ = state.questions[state.currentQuestionIndex];
  const prevStats = state.mistakeStats ?? {};
  const nextMistakeStats = currentQ
    ? {
        ...prevStats,
        [currentQ.id]: {
          right: (prevStats[currentQ.id]?.right ?? 0) + correctCount,
          wrong: (prevStats[currentQ.id]?.wrong ?? 0) + wrongCount,
        },
      }
    : prevStats;

  const hasThreeCombo = ALL_STUDENT_IDS.some((id) => nextCombos[id] >= 3);

  return {
    ...state,
    phase: 'reveal',
    studentScores: nextScores,
    teamScore: nextTeamScore,
    studentCombos: nextCombos,
    feverActive: hasThreeCombo,
    mistakeStats: nextMistakeStats,
    gameState: {
      ...state.gameState,
      arcade: {
        ...state.gameState.arcade,
        zepOx: {
          ...zepOx,
          roundSecondsLeft: 0,
          eliminatedIds,
          roundSolved: true,
        },
      },
    },
    soundEvent: nextSoundEvent(state.soundEvent, correctCount > 0 ? 'correct' : 'wrong'),
  };
}

/**
 * 1초마다 호출되는 아케이드 타이머 틱 처리
 * 일시정지 상태이거나 무제한 시간(untimedMode) 옵션이면 시간을 감소시키지 않는다.
 */
export function tickArcadeTimer(state: RoomState): RoomState {
  if (state.phase !== 'question' || state.paused || state.options?.untimedMode) {
    return state;
  }

  if (state.gameType === 'zep-ox') {
    const nextSeconds = state.gameState.arcade.zepOx.roundSecondsLeft - 1;
    if (nextSeconds <= 0) {
      return resolveZepOxRound(state);
    }
    return {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          zepOx: {
            ...state.gameState.arcade.zepOx,
            roundSecondsLeft: nextSeconds,
          },
        },
      },
    };
  }

  if (isSelfPacedArcade(state.gameType)) {
    const nextTimeLeft = state.gameState.arcade.timeLeftSec - 1;
    if (nextTimeLeft <= 0) {
      return {
        ...state,
        phase: 'finished',
        feverActive: false,
        gameState: {
          ...state.gameState,
          arcade: {
            ...state.gameState.arcade,
            timeLeftSec: 0,
          },
        },
        soundEvent: nextSoundEvent(state.soundEvent, 'finish'),
      };
    }

    const nextCombos = state.studentCombos ?? { s1: 0, s2: 0, s3: 0 };
    const hasThreeCombo = ALL_STUDENT_IDS.some((id) => nextCombos[id] >= 3);

    return {
      ...state,
      feverActive: nextTimeLeft <= 30 || hasThreeCombo,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          timeLeftSec: nextTimeLeft,
        },
      },
    };
  }

  return state;
}
