import { describe, expect, it } from 'vitest';
import {
  BOARD_TILES,
  checkAnswer,
  connectStudent,
  createInitialRoomState,
  DEFAULT_ROOM_OPTIONS,
  nextQuestion,
  resetGame,
  revealQuestion,
  startGame,
  submitStudentAnswer,
  togglePause,
  triggerStudentAction,
} from './gameEngine';
import { handleArcadeAnswer, tickArcadeTimer } from './arcadeEngine';
import {
  getBgmVolume,
  getSfxVolume,
  setBgmTempoMultiplier,
  setBgmVolume,
  setSfxVolume,
} from './sound';
import { isTtsSupported, speakKorean, stopSpeaking } from './tts';
import { DEFAULT_QUIZ_SETS } from './sampleQuizzes';
import type { QuestionItem, QuizSet, StudentProfile } from './types';

const SAMPLE_STUDENTS: StudentProfile[] = [
  { id: 's1', name: '민수', photoDataUrl: null, shirtColor: '#EF4444' },
  { id: 's2', name: '서연', photoDataUrl: null, shirtColor: '#3B82F6' },
  { id: 's3', name: '지호', photoDataUrl: null, shirtColor: '#10B981' },
];

function createShortQuizSet(): QuizSet {
  return {
    id: 'test-short',
    title: '테스트 퀴즈',
    subject: '수학',
    updatedAt: 1740000000000,
    questions: [
      {
        id: 'q1',
        type: 'ox',
        prompt: '1 + 1 = 2',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'q2',
        type: 'multiple',
        prompt: '2 + 3 = ?',
        options: ['4', '5', '6', '7'],
        correctAnswer: '1',
      },
    ],
  };
}

describe('DEFAULT_QUIZ_SETS 검증', () => {
  it('기본 문제 세트 9종(기본 2종 + 1-2 수학 7종 52문항)과 모든 그림 문항의 안전한 인라인 SVG DataURL을 검증한다', () => {
    expect(DEFAULT_QUIZ_SETS).toHaveLength(9);

    // 기존 기본 2종: 4가지 유형 모두 포함
    const [set1, set2, ...g1s2Sets] = DEFAULT_QUIZ_SETS;
    expect(set1.questions).toHaveLength(8);
    expect(set2.questions).toHaveLength(6);

    for (const set of [set1, set2]) {
      const types = new Set(set.questions.map((q) => q.type));
      expect(types.has('ox')).toBe(true);
      expect(types.has('multiple')).toBe(true);
      expect(types.has('image')).toBe(true);
      expect(types.has('number')).toBe(true);

      const imageQuestions = set.questions.filter((q) => q.type === 'image');
      expect(imageQuestions.length).toBeGreaterThanOrEqual(1);
    }

    // 1학년 2학기 수학 7종(g1s2-*): 총 52문항
    expect(g1s2Sets).toHaveLength(7);
    const totalG1S2Questions = g1s2Sets.reduce((sum, s) => sum + s.questions.length, 0);
    expect(totalG1S2Questions).toBe(52);
    for (const set of g1s2Sets) {
      expect(set.id).toMatch(/^g1s2-/);
      expect(set.subject).toBe('1학년 2학기 수학');
    }

    // 전체 9종 내 모든 image 문항은 안전한 인라인 SVG DataURL 사용
    const dangerousPattern = /<script|javascript:|<foreignObject|\bon[a-z]+\s*=/i;
    for (const set of DEFAULT_QUIZ_SETS) {
      for (const imgQ of set.questions.filter((q) => q.type === 'image')) {
        expect(imgQ.imageDataUrl).toMatch(/^data:image\/svg\+xml;utf8,/);
        expect(decodeURIComponent(imgQ.imageDataUrl ?? '')).not.toMatch(dangerousPattern);
      }
    }
  });
});

describe('checkAnswer 채점 경계값', () => {
  it('O/X 문항: 공백 트림, 대소문자 무시, 빈 값 처리', () => {
    const q: QuestionItem = {
      id: 'ox-1',
      type: 'ox',
      prompt: '테스트',
      options: ['O', 'X'],
      correctAnswer: 'O',
    };

    expect(checkAnswer(q, 'O')).toBe(true);
    expect(checkAnswer(q, 'o')).toBe(true);
    expect(checkAnswer(q, '  o  ')).toBe(true);
    expect(checkAnswer(q, 'X')).toBe(false);
    expect(checkAnswer(q, '')).toBe(false);
    expect(checkAnswer(q, '   ')).toBe(false);
  });

  it('객관식/그림 문항: 인덱스 문자열 공백·앞0 처리 및 오답/빈 값', () => {
    const multipleQ: QuestionItem = {
      id: 'm-1',
      type: 'multiple',
      prompt: '테스트',
      options: ['가', '나', '다', '라'],
      correctAnswer: '2',
    };
    const imageQ: QuestionItem = {
      id: 'img-1',
      type: 'image',
      prompt: '그림 테스트',
      imageDataUrl: 'data:image/svg+xml;utf8,<svg/>',
      options: ['1', '2', '3', '4'],
      correctAnswer: '0',
    };

    expect(checkAnswer(multipleQ, '2')).toBe(true);
    expect(checkAnswer(multipleQ, ' 02 ')).toBe(true);
    expect(checkAnswer(multipleQ, '1')).toBe(false);
    expect(checkAnswer(multipleQ, '')).toBe(false);

    expect(checkAnswer(imageQ, '0')).toBe(true);
    expect(checkAnswer(imageQ, '00')).toBe(true);
    expect(checkAnswer(imageQ, '3')).toBe(false);
  });

  it('숫자 패드 문항: 앞자리 0, 공백, 0 경계값, 비숫자 문자열 처리', () => {
    const numQ: QuestionItem = {
      id: 'n-1',
      type: 'number',
      prompt: '6 + 6 = ?',
      options: [],
      correctAnswer: '12',
    };
    const zeroQ: QuestionItem = {
      id: 'n-0',
      type: 'number',
      prompt: '5 - 5 = ?',
      options: [],
      correctAnswer: '0',
    };

    expect(checkAnswer(numQ, '12')).toBe(true);
    expect(checkAnswer(numQ, '0012')).toBe(true);
    expect(checkAnswer(numQ, ' 12 ')).toBe(true);
    expect(checkAnswer(numQ, '1 2')).toBe(true);
    expect(checkAnswer(numQ, '13')).toBe(false);
    expect(checkAnswer(numQ, 'abc')).toBe(false);
    expect(checkAnswer(numQ, '')).toBe(false);

    expect(checkAnswer(zeroQ, '0')).toBe(true);
    expect(checkAnswer(zeroQ, '000')).toBe(true);
    expect(checkAnswer(zeroQ, '-0')).toBe(true);
  });
});

describe('공통 상태 전이 (접속·시작·중복제출·종료·리셋)', () => {
  it('학생 접속은 중복 추가되지 않는다', () => {
    let state = createInitialRoomState({
      roomCode: '1234',
      gameType: 'rocket',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });

    state = connectStudent(state, 's1');
    state = connectStudent(state, 's1');
    state = connectStudent(state, 's2');

    expect(state.connectedStudentIds).toEqual(['s1', 's2']);
  });

  it('문항이 0개인 퀴즈 세트로 시작하면 즉시 finished 상태로 안전하게 전환된다', () => {
    const emptyQuiz: QuizSet = {
      id: 'empty',
      title: '빈 퀴즈',
      subject: '수학',
      questions: [],
      updatedAt: 0,
    };
    let state = createInitialRoomState({
      roomCode: '0000',
      gameType: 'rocket',
      students: SAMPLE_STUDENTS,
      quizSet: emptyQuiz,
    });

    state = startGame(state);
    expect(state.phase).toBe('finished');
    expect(state.soundEvent?.type).toBe('finish');
  });

  it('일반 게임에서 같은 학생의 중복 제출은 무시되고 점수가 중복 가산되지 않는다', () => {
    let state = createInitialRoomState({
      roomCode: '1111',
      gameType: 'rocket',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state);

    state = submitStudentAnswer(state, 's1', 'O');
    const scoreAfterFirst = state.studentScores.s1;
    const altitudeAfterFirst = state.gameState.rocket.altitude;

    state = submitStudentAnswer(state, 's1', 'O');
    expect(state.studentScores.s1).toBe(scoreAfterFirst);
    expect(state.teamScore).toBe(10);
    expect(state.gameState.rocket.altitude).toBe(altitudeAfterFirst);
  });

  it('마지막 문제에서 nextQuestion을 호출하면 finished 상태와 finish 사운드로 전환된다', () => {
    let state = createInitialRoomState({
      roomCode: '2222',
      gameType: 'rocket',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state);

    state = revealQuestion(state);
    expect(state.phase).toBe('reveal');

    state = nextQuestion(state);
    expect(state.phase).toBe('question');
    expect(state.currentQuestionIndex).toBe(1);

    state = nextQuestion(state);
    expect(state.phase).toBe('finished');
    expect(state.soundEvent?.type).toBe('finish');
  });

  it('resetGame은 접속 학생 목록을 유지하면서 점수와 게임 상태를 초기화하고 게임/퀴즈를 교체할 수 있다', () => {
    let state = createInitialRoomState({
      roomCode: '3333',
      gameType: 'rocket',
      students: SAMPLE_STUDENTS,
      quizSet: DEFAULT_QUIZ_SETS[0],
    });
    state = connectStudent(state, 's1');
    state = connectStudent(state, 's2');
    state = startGame(state);
    state = submitStudentAnswer(state, 's1', 'O');

    state = resetGame(state, 'cake', DEFAULT_QUIZ_SETS[1]);
    expect(state.phase).toBe('lobby');
    expect(state.gameType).toBe('cake');
    expect(state.quizSetId).toBe(DEFAULT_QUIZ_SETS[1].id);
    expect(state.connectedStudentIds).toEqual(['s1', 's2']);
    expect(state.teamScore).toBe(0);
    expect(state.studentScores).toEqual({ s1: 0, s2: 0, s3: 0 });
    expect(state.gameState.cake.targetLayers).toBe(6);
  });
});

describe('1) 로켓 발사 (rocket)', () => {
  it('3명 모두 정답을 맞히면 슈퍼부스터가 발동하고 reveal로 전환된다', () => {
    let state = createInitialRoomState({
      roomCode: '4444',
      gameType: 'rocket',
      students: SAMPLE_STUDENTS,
      quizSet: DEFAULT_QUIZ_SETS[0],
    });
    state = startGame(state);
    expect(state.gameState.rocket.targetAltitude).toBe(100);

    state = submitStudentAnswer(state, 's1', 'O');
    expect(state.gameState.rocket.altitude).toBeGreaterThan(0);
    expect(state.gameState.rocket.lastSuperBoost).toBe(false);

    state = submitStudentAnswer(state, 's2', 'O');
    const altitudeBeforeThird = state.gameState.rocket.altitude;

    state = submitStudentAnswer(state, 's3', 'O');
    expect(state.gameState.rocket.lastSuperBoost).toBe(true);
    expect(state.gameState.rocket.boostCount).toBe(1);
    expect(state.gameState.rocket.altitude).toBeGreaterThanOrEqual(altitudeBeforeThird + 10);
    expect(state.soundEvent?.type).toBe('boost');
    expect(state.phase).toBe('reveal');
    expect(state.teamScore).toBe(30);
  });
});

describe('2) 보물섬 보드게임 (board)', () => {
  it('정답자 주사위 대기 → action 전환 → bonus(+1칸), treasure(+20점), goal 클램핑 → reveal 전환', () => {
    expect(BOARD_TILES).toHaveLength(12);

    let state = createInitialRoomState({
      roomCode: '5555',
      gameType: 'board',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state);

    // s1, s2 정답, s3 오답
    state = submitStudentAnswer(state, 's1', 'O');
    state = submitStudentAnswer(state, 's2', 'O');
    state = submitStudentAnswer(state, 's3', 'X');

    expect(state.phase).toBe('action');
    expect(state.gameState.board.pendingRollIds).toEqual(['s1', 's2']);

    // s1이 주사위 2 → 2번 칸(bonus +1) 도착 → 3번 칸으로 이동!
    state = triggerStudentAction(state, 's1', 'ROLL_DICE', 2);
    expect(state.gameState.board.positions.s1).toBe(3);
    expect(state.gameState.board.lastRoll?.dice).toBe(2);
    expect(state.gameState.board.lastRoll?.eventText).toContain('점프');
    expect(state.phase).toBe('action'); // s2가 아직 남아있음

    // s3(오답자)이 주사위 굴리려 해도 무시됨
    const ignored = triggerStudentAction(state, 's3', 'ROLL_DICE', 3);
    expect(ignored).toBe(state);

    // s2(0번 칸)는 선두 s1(3번 칸)보다 3칸 뒤처져 추격 부스터(+1칸) 합산: 주사위 3 + 1 = 4번 칸 도착 → 전원 완료로 reveal 전환
    state = triggerStudentAction(state, 's2', 'ROLL_DICE', 3);
    expect(state.gameState.board.positions.s2).toBe(4);
    expect(state.gameState.board.lastRoll?.eventText).toContain('추격 부스터 +1칸!');
    expect(state.gameState.board.pendingRollIds).toEqual([]);
    expect(state.phase).toBe('reveal');

    // treasure(+20점) 및 도착(11번 칸) 클램핑 검증 (s1: 4번 칸, 선두 s2: 10번 칸 → 6칸 차이이므로 주사위 1 + 추격 부스터 1 = 6번 보물칸)
    const nearTreasure = {
      ...state,
      phase: 'action' as const,
      gameState: {
        ...state.gameState,
        board: {
          ...state.gameState.board,
          positions: { s1: 4, s2: 10, s3: 0 },
          pendingRollIds: ['s1', 's2'] as ('s1' | 's2' | 's3')[],
        },
      },
    };

    const afterTreasure = triggerStudentAction(nearTreasure, 's1', 'ROLL_DICE', 1);
    expect(afterTreasure.gameState.board.positions.s1).toBe(6);
    expect(afterTreasure.teamScore).toBe(nearTreasure.teamScore + 20);
    expect(afterTreasure.gameState.board.lastRoll?.eventText).toContain('추격 부스터 +1칸!');

    // 10번 칸에서 주사위 3을 굴려도 11번 칸(goal)에서 클램핑된다
    const afterGoal = triggerStudentAction(afterTreasure, 's2', 'ROLL_DICE', 3);
    expect(afterGoal.gameState.board.positions.s2).toBe(11);
    expect(afterGoal.gameState.board.lastRoll?.eventText).toContain('도착');
    expect(afterGoal.phase).toBe('reveal');
  });

  it('선두와 3칸 이상 벌어졌을 때만 추격 부스터(+1칸)가 자동 합산되고 최종 칸 클램핑을 유지한다', () => {
    let state = createInitialRoomState({
      roomCode: '5556',
      gameType: 'board',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state);

    // 1) 2칸 차이(s1: 5, s2: 3)에서는 추격 부스터가 발동하지 않는다
    const gapTwoState = {
      ...state,
      phase: 'action' as const,
      gameState: {
        ...state.gameState,
        board: {
          ...state.gameState.board,
          positions: { s1: 5, s2: 3, s3: 1 },
          pendingRollIds: ['s2', 's3'] as ('s1' | 's2' | 's3')[],
        },
      },
    };
    const afterGapTwo = triggerStudentAction(gapTwoState, 's2', 'ROLL_DICE', 2);
    expect(afterGapTwo.gameState.board.positions.s2).toBe(5);
    expect(afterGapTwo.gameState.board.lastRoll?.dice).toBe(2);
    expect(afterGapTwo.gameState.board.lastRoll?.eventText).toBeNull();

    // 2) 3칸 이상 차이(선두 5, s3: 1 → 4칸 차이)에서는 기본 주사위 2 + 추격 부스터 1 = 3칸 전진(4번 칸 도착)
    const afterCatchUp = triggerStudentAction(afterGapTwo, 's3', 'ROLL_DICE', 2);
    expect(afterCatchUp.gameState.board.positions.s3).toBe(4);
    expect(afterCatchUp.gameState.board.lastRoll?.dice).toBe(2);
    expect(afterCatchUp.gameState.board.lastRoll?.eventText).toContain('추격 부스터 +1칸!');

    // 3) 도착 직전(선두 s1: 11, s3: 8 → 3칸 차이)에서 주사위 3 + 추격 부스터 1이어도 11번 칸으로 안전하게 클램핑된다
    const nearGoalCatchUp = {
      ...afterCatchUp,
      phase: 'action' as const,
      gameState: {
        ...afterCatchUp.gameState,
        board: {
          ...afterCatchUp.gameState.board,
          positions: { s1: 11, s2: 5, s3: 8 },
          pendingRollIds: ['s3'] as ('s1' | 's2' | 's3')[],
        },
      },
    };
    const clampedGoal = triggerStudentAction(nearGoalCatchUp, 's3', 'ROLL_DICE', 3);
    expect(clampedGoal.gameState.board.positions.s3).toBe(11);
    expect(clampedGoal.gameState.board.lastRoll?.eventText).toContain('추격 부스터 +1칸!');
    expect(clampedGoal.gameState.board.lastRoll?.eventText).toContain('도착');
  });
});

describe('3) 케이크 쌓기 (cake)', () => {
  it('정답자가 케이크 던지기로 층을 쌓고 완료되면 reveal로 전환된다', () => {
    let state = createInitialRoomState({
      roomCode: '6666',
      gameType: 'cake',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state);
    expect(state.gameState.cake.targetLayers).toBe(6); // 최소 6층

    state = submitStudentAnswer(state, 's1', 'O');
    state = submitStudentAnswer(state, 's2', 'X');
    state = submitStudentAnswer(state, 's3', 'O');

    expect(state.phase).toBe('action');
    expect(state.gameState.cake.pendingThrowIds).toEqual(['s1', 's3']);

    state = triggerStudentAction(state, 's1', 'THROW_CAKE');
    expect(state.gameState.cake.layers).toBe(1);
    expect(state.gameState.cake.lastThrowerId).toBe('s1');
    expect(state.soundEvent?.type).toBe('cake');
    expect(state.phase).toBe('action');

    state = triggerStudentAction(state, 's3', 'THROW_CAKE');
    expect(state.gameState.cake.layers).toBe(2);
    expect(state.gameState.cake.lastThrowerId).toBe('s3');
    expect(state.gameState.cake.pendingThrowIds).toEqual([]);
    expect(state.phase).toBe('reveal');

    state = nextQuestion(state);
    expect(state.phase).toBe('question');
    expect(state.gameState.cake.lastThrowerId).toBeNull();
  });
});

describe('4) 점프 풍선 터뜨리기 (jump)', () => {
  it('오답 시 재도전을 허용하고, 정답 시 풍선 팝과 점수가 1회만 기록된다', () => {
    let state = createInitialRoomState({
      roomCode: '7777',
      gameType: 'jump',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = connectStudent(state, 's1');
    state = startGame(state);

    // s1 오답 → 재도전 가능, phase 유지
    state = submitStudentAnswer(state, 's1', 'X');
    expect(state.phase).toBe('question');
    expect(state.studentScores.s1).toBe(0);
    expect(state.gameState.jump.poppedOptionIndex).toBeNull();
    expect(state.gameState.jump.recentJumps).toHaveLength(1);
    expect(state.gameState.jump.recentJumps[0]).toMatchObject({
      studentId: 's1',
      optionIndex: 1,
      isCorrect: false,
    });

    // s1 재도전 정답 → 풍선 팝 + 점수 가산 + 접속 학생(s1) 전원 정답으로 reveal 전환
    state = submitStudentAnswer(state, 's1', 'O');
    expect(state.studentScores.s1).toBe(10);
    expect(state.gameState.jump.poppedOptionIndex).toBe(0);
    expect(state.soundEvent?.type).toBe('pop');
    expect(state.gameState.jump.recentJumps).toHaveLength(2);
    expect(state.phase).toBe('reveal');

    // 이미 reveal 상태이거나 정답 제출 후 재제출은 무시
    const afterDuplicate = submitStudentAnswer(state, 's1', 'O');
    expect(afterDuplicate.studentScores.s1).toBe(10);
  });
});

describe('스프린트 1: 옵션·일시정지·오답통계·콤보/피버·볼륨·TTS', () => {
  it('startGame 옵션(시간·ZEP 라운드 시간·셔플 원본 불변)이 정확히 반영된다', () => {
    const originalIds = DEFAULT_QUIZ_SETS[0].questions.map((q) => q.id);
    const initial = createInitialRoomState({
      roomCode: '8001',
      gameType: 'gold-quest',
      students: SAMPLE_STUDENTS,
      quizSet: DEFAULT_QUIZ_SETS[0],
    });

    const started = startGame(initial, {
      arcadeDurationSec: 240,
      zepRoundDurationSec: 18,
      shuffleQuestions: true,
      untimedMode: true,
      autoReadTts: true,
    });

    expect(started.options).toEqual({
      ...DEFAULT_ROOM_OPTIONS,
      arcadeDurationSec: 240,
      zepRoundDurationSec: 18,
      shuffleQuestions: true,
      untimedMode: true,
      autoReadTts: true,
    });
    expect(started.gameState.arcade.durationSec).toBe(240);
    expect(started.gameState.arcade.timeLeftSec).toBe(240);
    expect(started.gameState.arcade.zepOx.roundDuration).toBe(18);
    expect(started.gameState.arcade.zepOx.roundSecondsLeft).toBe(18);
    // 원본 퀴즈 배열은 변하지 않아야 한다
    expect(DEFAULT_QUIZ_SETS[0].questions.map((q) => q.id)).toEqual(originalIds);
    expect(started.questions).toHaveLength(originalIds.length);
  });

  it('togglePause 및 untimedMode에서는 타이머가 감소하지 않고 일시정지 중 답안 제출이 무시된다', () => {
    let state = createInitialRoomState({
      roomCode: '8002',
      gameType: 'fishing',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state, { arcadeDurationSec: 60 });

    state = togglePause(state);
    expect(state.paused).toBe(true);
    expect(tickArcadeTimer(state).gameState.arcade.timeLeftSec).toBe(60);
    expect(handleArcadeAnswer(state, 's1', 'O')).toBe(state);

    state = togglePause(state);
    expect(state.paused).toBe(false);
    expect(tickArcadeTimer(state).gameState.arcade.timeLeftSec).toBe(59);

    // untimedMode에서는 타이머가 줄지 않는다
    const untimed = startGame(state, { arcadeDurationSec: 60, untimedMode: true });
    expect(tickArcadeTimer(untimed).gameState.arcade.timeLeftSec).toBe(60);
  });

  it('오답 통계(mistakeStats)가 문항별로 누적되고, 3콤보 또는 남은 시간 30초 이하에서 feverActive가 켜진다', () => {
    let state = createInitialRoomState({
      roomCode: '8003',
      gameType: 'fishing',
      students: SAMPLE_STUDENTS,
      quizSet: createShortQuizSet(),
    });
    state = startGame(state, { arcadeDurationSec: 60 });

    // s1 3연속 정답 → 3콤보 & feverActive = true
    state = handleArcadeAnswer(state, 's1', 'O'); // q1 정답
    state = handleArcadeAnswer(state, 's1', '1'); // q2 정답
    expect(state.studentCombos?.s1).toBe(2);
    expect(state.feverActive).toBe(false);

    state = handleArcadeAnswer(state, 's1', 'O'); // q1 정답 (3콤보!)
    expect(state.studentCombos?.s1).toBe(3);
    expect(state.feverActive).toBe(true);
    expect(state.mistakeStats?.q1).toEqual({ right: 2, wrong: 0 });
    expect(state.mistakeStats?.q2).toEqual({ right: 1, wrong: 0 });

    // s1 오답 → 콤보 0으로 초기화, feverActive 해제
    state = handleArcadeAnswer(state, 's1', '0'); // q2 오답
    expect(state.studentCombos?.s1).toBe(0);
    expect(state.feverActive).toBe(false);
    expect(state.mistakeStats?.q2).toEqual({ right: 1, wrong: 1 });

    // 남은 시간 31초 → 1초 틱 → 30초 되며 feverActive = true
    const nearFever = {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          timeLeftSec: 31,
        },
      },
    };
    const afterTick = tickArcadeTimer(nearFever);
    expect(afterTick.gameState.arcade.timeLeftSec).toBe(30);
    expect(afterTick.feverActive).toBe(true);
  });

  it('볼륨 클램핑, 템포 배율, TTS 유틸이 브라우저 미지원 환경에서도 안전하게 동작한다', () => {
    setBgmVolume(1.5);
    expect(getBgmVolume()).toBe(1);
    setBgmVolume(-0.3);
    expect(getBgmVolume()).toBe(0);
    setBgmVolume(0.7);
    expect(getBgmVolume()).toBe(0.7);

    setSfxVolume(0.5);
    expect(getSfxVolume()).toBe(0.5);
    setSfxVolume(0.85);
    expect(getSfxVolume()).toBe(0.85);

    expect(() => setBgmTempoMultiplier(1.18)).not.toThrow();
    expect(() => setBgmTempoMultiplier(1.0)).not.toThrow();

    expect(typeof isTtsSupported()).toBe('boolean');
    expect(() => speakKorean('3 더하기 4는 얼마일까요?')).not.toThrow();
    expect(() => stopSpeaking()).not.toThrow();
  });
});
