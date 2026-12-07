import { describe, expect, it } from 'vitest';
import {
  BOARD_TILES,
  checkAnswer,
  connectStudent,
  createInitialRoomState,
  nextQuestion,
  resetGame,
  revealQuestion,
  startGame,
  submitStudentAnswer,
  triggerStudentAction,
} from './gameEngine';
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
  it('기본 문제 세트 2종이 4가지 유형을 모두 포함하고 그림 문항은 인라인 SVG DataURL을 사용한다', () => {
    expect(DEFAULT_QUIZ_SETS).toHaveLength(2);

    const [set1, set2] = DEFAULT_QUIZ_SETS;
    expect(set1.questions).toHaveLength(8);
    expect(set2.questions).toHaveLength(6);

    for (const set of DEFAULT_QUIZ_SETS) {
      const types = new Set(set.questions.map((q) => q.type));
      expect(types.has('ox')).toBe(true);
      expect(types.has('multiple')).toBe(true);
      expect(types.has('image')).toBe(true);
      expect(types.has('number')).toBe(true);

      const imageQuestions = set.questions.filter((q) => q.type === 'image');
      expect(imageQuestions.length).toBeGreaterThanOrEqual(1);
      for (const imgQ of imageQuestions) {
        expect(imgQ.imageDataUrl).toMatch(/^data:image\/svg\+xml;utf8,/);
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

    // s2가 주사위 3 → 3번 칸(normal) 도착 → 전원 주사위 완료로 reveal 전환
    state = triggerStudentAction(state, 's2', 'ROLL_DICE', 3);
    expect(state.gameState.board.positions.s2).toBe(3);
    expect(state.gameState.board.pendingRollIds).toEqual([]);
    expect(state.phase).toBe('reveal');

    // treasure(+20점) 및 도착(11번 칸) 클램핑 검증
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

    const afterTreasure = triggerStudentAction(nearTreasure, 's1', 'ROLL_DICE', 2);
    expect(afterTreasure.gameState.board.positions.s1).toBe(6);
    expect(afterTreasure.teamScore).toBe(nearTreasure.teamScore + 20);

    // 10번 칸에서 주사위 3을 굴려도 11번 칸(goal)에서 클램핑된다
    const afterGoal = triggerStudentAction(afterTreasure, 's2', 'ROLL_DICE', 3);
    expect(afterGoal.gameState.board.positions.s2).toBe(11);
    expect(afterGoal.gameState.board.lastRoll?.eventText).toContain('도착');
    expect(afterGoal.phase).toBe('reveal');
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
