import { describe, expect, it } from 'vitest';
import {
  buildZepZonesForQuestion,
  createInitialArcadeState,
  handleArcadeAnswer,
  handleCafeServe,
  handleFishCatch,
  handleGoldPickChest,
  handleRedLightStep,
  handleSkyJump,
  handleTowerAction,
  handleZepMove,
  isArcadeGameType,
  isSelfPacedArcade,
  resolveZepOxRound,
  tickArcadeTimer,
} from './arcadeEngine';
import { createInitialRoomState, nextQuestion, startGame } from './gameEngine';
import type { QuestionItem, QuizSet, RoomState, StudentProfile } from './types';

const SAMPLE_STUDENTS: StudentProfile[] = [
  { id: 's1', name: '민수', photoDataUrl: null, shirtColor: '#EF4444' },
  { id: 's2', name: '서연', photoDataUrl: null, shirtColor: '#3B82F6' },
  { id: 's3', name: '지호', photoDataUrl: null, shirtColor: '#10B981' },
];

const ARCADE_QUIZ: QuizSet = {
  id: 'arcade-test-quiz',
  title: '아케이드 테스트 퀴즈',
  subject: '수학',
  updatedAt: 1740000000000,
  questions: [
    {
      id: 'aq1',
      type: 'ox',
      prompt: '2 + 3 = 5',
      options: ['O', 'X'],
      correctAnswer: 'O',
    },
    {
      id: 'aq2',
      type: 'multiple',
      prompt: '4 + 5 = ?',
      options: ['7', '8', '9', '10'],
      correctAnswer: '2',
    },
    {
      id: 'aq3',
      type: 'number',
      prompt: '1 + 0 = ?',
      options: [],
      correctAnswer: '1',
    },
  ],
};

function startArcadeRoom(
  gameType:
    | 'gold-quest'
    | 'fishing'
    | 'sky-jump'
    | 'zep-ox'
    | 'cafe'
    | 'tower-defense'
    | 'red-light',
): RoomState {
  const initial = createInitialRoomState({
    roomCode: '9999',
    gameType,
    students: SAMPLE_STUDENTS,
    quizSet: ARCADE_QUIZ,
  });
  return startGame(initial);
}

describe('아케이드 유틸 및 구역 생성', () => {
  it('아케이드 타입 및 자기주도형 판별이 정확하다', () => {
    expect(isArcadeGameType('gold-quest')).toBe(true);
    expect(isArcadeGameType('fishing')).toBe(true);
    expect(isArcadeGameType('sky-jump')).toBe(true);
    expect(isArcadeGameType('zep-ox')).toBe(true);
    expect(isArcadeGameType('rocket')).toBe(false);

    expect(isSelfPacedArcade('gold-quest')).toBe(true);
    expect(isSelfPacedArcade('fishing')).toBe(true);
    expect(isSelfPacedArcade('sky-jump')).toBe(true);
    expect(isSelfPacedArcade('zep-ox')).toBe(false);
  });

  it('buildZepZonesForQuestion: O/X, 4지선다, 숫자(0 근처 음수 없음/중복 없음) 구역을 생성한다', () => {
    const oxRes = buildZepZonesForQuestion(ARCADE_QUIZ.questions[0]);
    expect(oxRes.zones).toHaveLength(2);
    expect(oxRes.correctZoneIndex).toBe(0);

    const multiRes = buildZepZonesForQuestion(ARCADE_QUIZ.questions[1]);
    expect(multiRes.zones).toHaveLength(4);
    expect(multiRes.correctZoneIndex).toBe(2);

    const zeroNumQ: QuestionItem = {
      id: 'zero-q',
      type: 'number',
      prompt: '0 + 0 = ?',
      options: [],
      correctAnswer: '0',
    };
    const numRes = buildZepZonesForQuestion(zeroNumQ);
    expect(numRes.zones).toHaveLength(4);
    const values = numRes.zones.map((z) => Number(z.value));
    expect(new Set(values).size).toBe(4);
    expect(values.every((v) => v >= 0)).toBe(true);
    expect(numRes.zones[numRes.correctZoneIndex].value).toBe('0');
  });

  it('createInitialArcadeState는 0~25층 발판과 ZEP 초기 위치를 올바르게 구성한다', () => {
    const arcade = createInitialArcadeState(ARCADE_QUIZ.questions, 120);
    expect(arcade.durationSec).toBe(120);
    expect(arcade.timeLeftSec).toBe(120);
    expect(arcade.skyJump.platforms).toHaveLength(26);
    expect(arcade.zepOx.roundDuration).toBe(12);
    expect(arcade.zepOx.roundSecondsLeft).toBe(12);
  });
});

describe('1) 황금 보물찾기 (gold-quest)', () => {
  it('정답 시 3개의 보물상자가 열리고 상자 선택 시 보상·역전 이벤트와 점수가 반영된다', () => {
    let state = startArcadeRoom('gold-quest');

    // s1 정답 → 상자 3개 오픈, 문항 인덱스 순환
    state = handleArcadeAnswer(state, 's1', 'O');
    expect(state.gameState.arcade.goldQuest.questionIndex.s1).toBe(1);
    expect(state.gameState.arcade.goldQuest.pendingChests.s1).toHaveLength(3);
    expect(state.soundEvent?.type).toBe('correct');

    // 테스트용으로 상자 보상 종류를 고정해 역전 이벤트 경계값 검증
    state = {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          goldQuest: {
            ...state.gameState.arcade.goldQuest,
            gold: { s1: 0, s2: 100, s3: 40 },
            pendingChests: {
              s1: [
                { kind: 'double', label: '2배' },
                { kind: 'swap', label: '바꾸기' },
                { kind: 'take-20', label: '20% 가져오기' },
              ],
              s2: [{ kind: 'gift-all', label: '모두 선물' }],
            },
          },
        },
      },
    };

    // 0원에서 double 선택 → +30 보너스
    const afterDouble = handleGoldPickChest(state, 's1', 0);
    expect(afterDouble.gameState.arcade.goldQuest.gold.s1).toBe(30);
    expect(afterDouble.gameState.arcade.goldQuest.pendingChests.s1).toBeUndefined();
    expect(afterDouble.studentScores.s1).toBe(30);
    expect(afterDouble.teamScore).toBe(170);
    expect(afterDouble.soundEvent?.type).toBe('boost');

    // s1(0)이 1등 s2(100)와 swap → s1=100, s2=0
    const afterSwap = handleGoldPickChest(state, 's1', 1);
    expect(afterSwap.gameState.arcade.goldQuest.gold.s1).toBe(100);
    expect(afterSwap.gameState.arcade.goldQuest.gold.s2).toBe(0);

    // s1(0)이 1등 s2(100)에게서 take-20 → 20 가져오기
    const afterTake = handleGoldPickChest(state, 's1', 2);
    expect(afterTake.gameState.arcade.goldQuest.gold.s1).toBe(20);
    expect(afterTake.gameState.arcade.goldQuest.gold.s2).toBe(80);

    // s2가 gift-all → 3명 모두 +15
    const afterGift = handleGoldPickChest(state, 's2', 0);
    expect(afterGift.gameState.arcade.goldQuest.gold).toEqual({ s1: 15, s2: 115, s3: 55 });
  });
});

describe('2) 낚시왕 (fishing)', () => {
  it('정답으로 낚시 기회를 얻고, 3회 낚시 시 낚싯대 레벨업 및 전설 물고기 사운드가 동작한다', () => {
    let state = startArcadeRoom('fishing');

    // 기회 0일 때 낚시 시도 → 무시
    expect(handleFishCatch(state, 's1', true, 0.9)).toBe(state);

    // 3문제 연속 정답 → pendingCasts 3
    state = handleArcadeAnswer(state, 's1', 'O');
    state = handleArcadeAnswer(state, 's1', '2');
    state = handleArcadeAnswer(state, 's1', '1');
    expect(state.gameState.arcade.fishing.pendingCasts.s1).toBe(3);
    expect(state.gameState.arcade.fishing.questionIndex.s1).toBe(0); // 3문항 순환

    // 1회차: 황금붕어 (5kg)
    state = handleFishCatch(state, 's1', false, 0.2);
    expect(state.gameState.arcade.fishing.lastCatch?.fishKind).toBe('goldfish');
    expect(state.gameState.arcade.fishing.totalWeight.s1).toBe(5);
    expect(state.soundEvent?.type).toBe('pop');

    // 2회차: 대왕문어 (25kg)
    state = handleFishCatch(state, 's1', false, 0.7);
    expect(state.gameState.arcade.fishing.lastCatch?.fishKind).toBe('octopus');
    expect(state.gameState.arcade.fishing.totalWeight.s1).toBe(30);

    // 3회차: 타이밍 보너스 + 높은 roll → 전설의 고래 (80kg), 낚싯대 레벨 2로 업그레이드!
    state = handleFishCatch(state, 's1', true, 0.9);
    expect(state.gameState.arcade.fishing.lastCatch?.fishKind).toBe('whale');
    expect(state.gameState.arcade.fishing.totalWeight.s1).toBe(110);
    expect(state.gameState.arcade.fishing.rodLevel.s1).toBe(2);
    expect(state.studentScores.s1).toBe(110);
    expect(state.teamScore).toBe(110);
    expect(state.soundEvent?.type).toBe('boost');
  });
});

describe('3) 하늘 계단 점프 (sky-jump)', () => {
  it('에너지 획득 후 정상 점프(+1), 스프링(+2), 미끄러짐(-1/0 유지)이 정확히 동작한다', () => {
    let state = startArcadeRoom('sky-jump');

    // 에너지 0일 때 점프 무시
    expect(handleSkyJump(state, 's1', 0)).toBe(state);

    // 정답 → 에너지 +3
    state = handleArcadeAnswer(state, 's1', 'O');
    expect(state.gameState.arcade.skyJump.energy.s1).toBe(3);

    // 0층에서 틀린 레인으로 점프 → 미끄러짐이지만 높이 0 유지
    const level1Safe = state.gameState.arcade.skyJump.platforms[1].safeLane;
    const wrongLane = ((level1Safe + 1) % 3) as 0 | 1 | 2;
    state = handleSkyJump(state, 's1', wrongLane);
    expect(state.gameState.arcade.skyJump.height.s1).toBe(0);
    expect(state.gameState.arcade.skyJump.lastAction?.kind).toBe('slip');
    expect(state.soundEvent?.type).toBe('wrong');

    // 올바른 레인 점프 → 1층 (+10점)
    state = handleSkyJump(state, 's1', level1Safe);
    expect(state.gameState.arcade.skyJump.height.s1).toBe(1);
    expect(state.studentScores.s1).toBe(10);
    expect(state.gameState.arcade.skyJump.lastAction?.kind).toBe('jump');

    // 3층에서 4층(spring 발판) 정답 레인으로 점프 → +2층(5층)!
    state = {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          skyJump: {
            ...state.gameState.arcade.skyJump,
            height: { ...state.gameState.arcade.skyJump.height, s1: 3 },
            energy: { ...state.gameState.arcade.skyJump.energy, s1: 2 },
          },
        },
      },
    };
    const level4Platform = state.gameState.arcade.skyJump.platforms[4];
    expect(level4Platform.kind).toBe('spring');
    state = handleSkyJump(state, 's1', level4Platform.safeLane);
    expect(state.gameState.arcade.skyJump.height.s1).toBe(5);
    expect(state.gameState.arcade.skyJump.lastAction?.kind).toBe('spring');
    expect(state.gameState.arcade.skyJump.lastAction?.delta).toBe(2);
    expect(state.studentScores.s1).toBe(50);
    expect(state.soundEvent?.type).toBe('boost');
  });
});

describe('4) ZEP OX 서바이벌 (zep-ox) 및 타이머', () => {
  it('이동 클램핑, 타이머 종료 자동 정산(구역 판정), 다음 문제 구역 갱신이 동작한다', () => {
    let state = startArcadeRoom('zep-ox');

    // 좌표 클램핑 (6 ~ 94)
    state = handleZepMove(state, 's1', -20, 150);
    expect(state.gameState.arcade.zepOx.positions.s1).toEqual({ x: 6, y: 94 });

    // 1번 문제(O/X, 정답 O = 0번 구역 x < 50): s1(O), s2(X), s3(X)
    state = handleZepMove(state, 's2', 75, 50);
    state = handleZepMove(state, 's3', 80, 50);

    // 타이머 1초 남기고 틱 → 0초 되며 자동 정산(reveal)
    state = {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          zepOx: {
            ...state.gameState.arcade.zepOx,
            roundSecondsLeft: 1,
          },
        },
      },
    };

    state = tickArcadeTimer(state);
    expect(state.phase).toBe('reveal');
    expect(state.gameState.arcade.zepOx.roundSolved).toBe(true);
    expect(state.studentScores.s1).toBe(20);
    expect(state.studentScores.s2).toBe(0);
    expect(state.gameState.arcade.zepOx.eliminatedIds).toEqual(['s2', 's3']);

    // 이미 정산된 라운드 재호출 시 점수 중복 가산 없음
    expect(resolveZepOxRound(state)).toBe(state);

    // nextQuestion → 2번 문제(4지선다, 정답 index 2 = 좌하 x<50, y>=50)로 구역 갱신
    state = nextQuestion(state);
    expect(state.phase).toBe('question');
    expect(state.gameState.arcade.zepOx.zones).toHaveLength(4);
    expect(state.gameState.arcade.zepOx.correctZoneIndex).toBe(2);
    expect(state.gameState.arcade.zepOx.roundSecondsLeft).toBe(12);
    expect(state.gameState.arcade.zepOx.eliminatedIds).toEqual([]);
    expect(state.gameState.arcade.zepOx.roundSolved).toBe(false);
  });

  it('자기주도 아케이드 타이머가 0초가 되면 finished 상태와 finish 사운드로 전환된다', () => {
    let state = startArcadeRoom('gold-quest');
    state = {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          timeLeftSec: 1,
        },
      },
    };

    state = tickArcadeTimer(state);
    expect(state.phase).toBe('finished');
    expect(state.gameState.arcade.timeLeftSec).toBe(0);
    expect(state.soundEvent?.type).toBe('finish');
  });
});

describe('5) 동물 카페 서빙 (cafe)', () => {
  it('정답으로 재료를 충전하고 서빙하면 주문 순환·점수·서빙 수가 올라간다', () => {
    let state = startArcadeRoom('cafe');
    expect(isArcadeGameType('cafe')).toBe(true);
    expect(isSelfPacedArcade('cafe')).toBe(true);

    // 재료 0일 때 서빙 시도 → 무시
    expect(handleCafeServe(state, 's1')).toBe(state);

    // 정답 → 재료 +2
    state = handleArcadeAnswer(state, 's1', 'O');
    expect(state.gameState.arcade.cafe.stock.s1).toBe(2);

    // 1회 서빙 (bread → juice)
    state = handleCafeServe(state, 's1');
    expect(state.gameState.arcade.cafe.stock.s1).toBe(1);
    expect(state.gameState.arcade.cafe.served.s1).toBe(1);
    expect(state.gameState.arcade.cafe.customerOrder.s1).toBe('juice');
    expect(state.studentScores.s1).toBe(15);
    expect(state.teamScore).toBe(15);
    expect(state.soundEvent?.type).toBe('pop');

    // 2회 서빙 (juice → icecream)
    state = handleCafeServe(state, 's1');
    expect(state.gameState.arcade.cafe.customerOrder.s1).toBe('icecream');
    expect(state.studentScores.s1).toBe(30);
  });
});

describe('6) 타워 디펜스 (tower-defense)', () => {
  it('정답으로 에너지를 모아 타워 건설·별빛 빔 공격·웨이브 클리어·3초마다 슬라임 공격이 동작한다', () => {
    let state = startArcadeRoom('tower-defense');
    expect(handleTowerAction(state, 's1', 'build')).toBe(state); // 에너지 0 무시

    // 3문제 정답 → 에너지 6
    state = handleArcadeAnswer(state, 's1', 'O');
    state = handleArcadeAnswer(state, 's1', '2');
    state = handleArcadeAnswer(state, 's1', '1');
    expect(state.gameState.arcade.towerDefense.energy.s1).toBe(6);

    // 타워 건설: towers 1 -> 2, 점수 +15
    state = handleTowerAction(state, 's1', 'build');
    expect(state.gameState.arcade.towerDefense.towers).toBe(2);
    expect(state.soundEvent?.type).toBe('cake');
    expect(state.studentScores.s1).toBe(15);

    // 별빛 빔 공격 (damage = 15 + 2*4 = 23): slimeHp 60 -> 37 -> 14 -> 웨이브 2 클리어!
    state = handleTowerAction(state, 's1', 'beam');
    expect(state.gameState.arcade.towerDefense.slimeHp).toBe(37);
    expect(state.soundEvent?.type).toBe('pop');

    state = handleTowerAction(state, 's1', 'beam');
    expect(state.gameState.arcade.towerDefense.slimeHp).toBe(14);

    state = handleTowerAction(state, 's1', 'beam');
    expect(state.gameState.arcade.towerDefense.wave).toBe(2);
    expect(state.gameState.arcade.towerDefense.maxSlimeHp).toBe(80);
    expect(state.gameState.arcade.towerDefense.slimeHp).toBe(80);
    expect(state.soundEvent?.type).toBe('boost');

    // 3초마다(timeLeftSec % 3 === 0) 슬라임 성벽 공격
    state = {
      ...state,
      gameState: {
        ...state.gameState,
        arcade: {
          ...state.gameState.arcade,
          timeLeftSec: 178, // 틱 후 177 (3의 배수)
        },
      },
    };
    state = tickArcadeTimer(state);
    expect(state.gameState.arcade.towerDefense.castleHp).toBe(96); // 100 - max(2, 6 - 2) = 96
  });
});

describe('7) 무궁화 꽃이 피었습니다 (red-light)', () => {
  it('초록불 전진, 타이머 신호 전환, 빨간불 들킴(얼음), 퀴즈 정답으로 얼음 해제 및 보너스 전진이 동작한다', () => {
    let state = startArcadeRoom('red-light');

    // 초록불 전진 (+6)
    state = handleRedLightStep(state, 's1');
    expect(state.gameState.arcade.redLight.progress.s1).toBe(6);
    expect(state.studentScores.s1).toBe(6);
    expect(state.soundEvent?.type).toBe('pop');

    // 4초 틱 → 빨간불 전환 (switchInSec: 3)
    state = tickArcadeTimer(state);
    state = tickArcadeTimer(state);
    state = tickArcadeTimer(state);
    state = tickArcadeTimer(state);
    expect(state.gameState.arcade.redLight.light).toBe('red');
    expect(state.gameState.arcade.redLight.switchInSec).toBe(3);

    // 빨간불에 움직임 → 들킴! (-10 → 0 클램핑, frozen = true)
    state = handleRedLightStep(state, 's1');
    expect(state.gameState.arcade.redLight.progress.s1).toBe(0);
    expect(state.gameState.arcade.redLight.frozen.s1).toBe(true);
    expect(state.soundEvent?.type).toBe('wrong');

    // 얼음 상태에서는 이동 무시
    expect(handleRedLightStep(state, 's1')).toBe(state);

    // 퀴즈 정답 → 얼음 해제 + 보너스 전진 (+12)
    state = handleArcadeAnswer(state, 's1', 'O');
    expect(state.gameState.arcade.redLight.frozen.s1).toBe(false);
    expect(state.gameState.arcade.redLight.progress.s1).toBe(12);
    expect(state.studentScores.s1).toBe(12);
  });
});
