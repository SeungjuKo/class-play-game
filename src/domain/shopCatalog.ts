import type {
  AvatarEquipment,
  ShopItem,
  ShopSlot,
  StudentHat,
  StudentId,
  StudentProfile,
} from './types';

const STUDENT_IDS: readonly StudentId[] = ['s1', 's2', 's3'];
const DEFAULT_STARTING_COINS = 30;

export const DEFAULT_EQUIPMENT: AvatarEquipment = {
  hat: 'hat-none',
  top: 'top-hoodie',
  bottom: 'bottom-shorts',
  rightHand: 'rh-none',
  leftHand: 'lh-none',
};

export const DEFAULT_OWNED_ITEMS: string[] = [
  'hat-none',
  'top-hoodie',
  'bottom-shorts',
  'rh-none',
  'lh-none',
];

export const SHOP_SLOT_META: Record<ShopSlot, { label: string; shortLabel: string }> = {
  hat: { label: '모자·머리장식', shortLabel: '모자' },
  top: { label: '상의·옷', shortLabel: '상의' },
  bottom: { label: '하의·신발', shortLabel: '하의' },
  rightHand: { label: '검·오른손 소품', shortLabel: '오른손' },
  leftHand: { label: '방패·왼손 소품', shortLabel: '왼손' },
};

/** 우리반 아바타 상점 전체 카탈로그 (총 39종) */
export const SHOP_ITEMS: ShopItem[] = [
  // ==================== 모자 (hat, 9종) ====================
  {
    id: 'hat-none',
    slot: 'hat',
    name: '기본 맨머리',
    description: '깔끔하고 단정한 기본 스타일이에요.',
    price: 0,
    rarity: 'basic',
    primaryColor: '#CBD5E1',
  },
  {
    id: 'hat-ribbon',
    slot: 'hat',
    name: '핑크 리본',
    description: '통통 튀는 귀여운 분홍색 리본이에요.',
    price: 20,
    rarity: 'cute',
    primaryColor: '#EC4899',
    secondaryColor: '#FBCFE8',
  },
  {
    id: 'hat-glasses',
    slot: 'hat',
    name: '동글 안경',
    description: '똑똑한 박사님 느낌의 동글이 안경이에요.',
    price: 25,
    rarity: 'cute',
    primaryColor: '#1E293B',
    secondaryColor: '#93C5FD',
  },
  {
    id: 'hat-cat',
    slot: 'hat',
    name: '고양이 귀',
    description: '야옹! 깜찍한 고양이 귀 머리띠예요.',
    price: 35,
    rarity: 'cute',
    primaryColor: '#F97316',
    secondaryColor: '#FED7AA',
  },
  {
    id: 'hat-dino',
    slot: 'hat',
    name: '공룡 후드',
    description: '크앙! 씩씩한 아기 공룡 후드 모자예요.',
    price: 50,
    rarity: 'hero',
    primaryColor: '#16A34A',
    secondaryColor: '#FACC15',
  },
  {
    id: 'hat-pirate',
    slot: 'hat',
    name: '해적 선장 모자',
    description: '보물섬을 누비는 멋진 해적 선장 모자예요.',
    price: 60,
    rarity: 'hero',
    primaryColor: '#1E293B',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'hat-astronaut-helmet',
    slot: 'hat',
    name: '우주 헬멧',
    description: '별나라 로켓을 탈 때 쓰는 우주 비행사 헬멧이에요.',
    price: 75,
    rarity: 'hero',
    primaryColor: '#E2E8F0',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'hat-wizard',
    slot: 'hat',
    name: '별빛 마법사 모자',
    description: '반짝이는 별이 수놓인 신비한 마법사 모자예요.',
    price: 90,
    rarity: 'legend',
    primaryColor: '#6D28D9',
    secondaryColor: '#FDE047',
  },
  {
    id: 'hat-crown',
    slot: 'hat',
    name: '전설의 황금 왕관',
    description: '우리반 최고의 퀴즈 왕에게 어울리는 황금 왕관이에요.',
    price: 130,
    rarity: 'legend',
    primaryColor: '#F59E0B',
    secondaryColor: '#EF4444',
  },

  // ==================== 상의 (top, 8종) ====================
  {
    id: 'top-hoodie',
    slot: 'top',
    name: '기본 후드티',
    description: '편안하고 활동하기 좋은 기본 후드티예요.',
    price: 0,
    rarity: 'basic',
    primaryColor: '#3B82F6',
    secondaryColor: '#DBEAFE',
  },
  {
    id: 'top-sport',
    slot: 'top',
    name: '무지개 체육복',
    description: '운동장에서 신나게 달릴 때 입는 알록달록 체육복이에요.',
    price: 25,
    rarity: 'cute',
    primaryColor: '#EF4444',
    secondaryColor: '#FACC15',
  },
  {
    id: 'top-explorer',
    slot: 'top',
    name: '탐험가 조끼',
    description: '주머니가 잔뜩 달린 모험가 탐험 조끼예요.',
    price: 35,
    rarity: 'cute',
    primaryColor: '#B45309',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'top-chef',
    slot: 'top',
    name: '요리사 재킷',
    description: '맛있는 케이크와 빵을 만드는 꼬마 셰프 옷이에요.',
    price: 40,
    rarity: 'cute',
    primaryColor: '#F8FAFC',
    secondaryColor: '#EF4444',
  },
  {
    id: 'top-princess',
    slot: 'top',
    name: '반짝 공주 드레스',
    description: '별빛처럼 반짝이는 사랑스러운 드레스예요.',
    price: 65,
    rarity: 'hero',
    primaryColor: '#F472B6',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'top-space',
    slot: 'top',
    name: '우주비행사 상의',
    description: '우주 정거장 마크가 달린 멋진 우주복 상의예요.',
    price: 75,
    rarity: 'hero',
    primaryColor: '#F1F5F9',
    secondaryColor: '#2563EB',
  },
  {
    id: 'top-wizard',
    slot: 'top',
    name: '별빛 마법사 로브',
    description: '마법 에너지가 가득 담긴 보라빛 로브예요.',
    price: 95,
    rarity: 'legend',
    primaryColor: '#5B21B6',
    secondaryColor: '#FDE047',
  },
  {
    id: 'top-knight',
    slot: 'top',
    name: '전설의 용사 갑옷',
    description: '우리반을 지키는 황금 문양 용사 갑옷이에요.',
    price: 120,
    rarity: 'legend',
    primaryColor: '#64748B',
    secondaryColor: '#F59E0B',
  },

  // ==================== 하의 (bottom, 7종) ====================
  {
    id: 'bottom-shorts',
    slot: 'bottom',
    name: '기본 반바지',
    description: '시원하고 가벼운 기본 반바지예요.',
    price: 0,
    rarity: 'basic',
    primaryColor: '#334155',
  },
  {
    id: 'bottom-jeans',
    slot: 'bottom',
    name: '멋쟁이 청바지',
    description: '어디에나 잘 어울리는 튼튼한 청바지예요.',
    price: 20,
    rarity: 'cute',
    primaryColor: '#1D4ED8',
    secondaryColor: '#93C5FD',
  },
  {
    id: 'bottom-track',
    slot: 'bottom',
    name: '달리기 트랙 팬츠',
    description: '바람처럼 빠르게 달릴 수 있는 줄무늬 바지예요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#0F172A',
    secondaryColor: '#22C55E',
  },
  {
    id: 'bottom-overalls',
    slot: 'bottom',
    name: '귀여운 멜빵 바지',
    description: '노란 단추가 포인트인 깜찍한 멜빵 바지예요.',
    price: 40,
    rarity: 'cute',
    primaryColor: '#2563EB',
    secondaryColor: '#FACC15',
  },
  {
    id: 'bottom-skirt',
    slot: 'bottom',
    name: '별빛 주름 치마',
    description: '빙글빙글 돌면 별이 반짝이는 주름 치마예요.',
    price: 50,
    rarity: 'hero',
    primaryColor: '#EC4899',
    secondaryColor: '#FDE047',
  },
  {
    id: 'bottom-space',
    slot: 'bottom',
    name: '우주 부츠 바지',
    description: '달 위에서도 붕붕 점프하는 우주 부츠 바지예요.',
    price: 65,
    rarity: 'hero',
    primaryColor: '#CBD5E1',
    secondaryColor: '#0284C7',
  },
  {
    id: 'bottom-knight',
    slot: 'bottom',
    name: '용사 강철 부츠',
    description: '어떤 장애물도 거뜬히 넘는 용사의 강철 부츠예요.',
    price: 90,
    rarity: 'legend',
    primaryColor: '#475569',
    secondaryColor: '#F59E0B',
  },

  // ==================== 오른손 무기·소품 (rightHand, 8종) ====================
  {
    id: 'rh-none',
    slot: 'rightHand',
    name: '빈손',
    description: '두 손 가볍게 출발해요.',
    price: 0,
    rarity: 'basic',
    primaryColor: '#CBD5E1',
  },
  {
    id: 'rh-icecream',
    slot: 'rightHand',
    name: '딸기 아이스크림',
    description: '달콤하고 시원한 딸기 아이스크림 콘이에요.',
    price: 20,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'rh-brush',
    slot: 'rightHand',
    name: '무지개 붓',
    description: '무지개색 그림을 쓱쓱 그리는 마법 붓이에요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#A855F7',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'rh-wand',
    slot: 'rightHand',
    name: '별빛 요술봉',
    description: '반짝! 정답을 부르는 황금 별 요술봉이에요.',
    price: 45,
    rarity: 'hero',
    primaryColor: '#FACC15',
    secondaryColor: '#EC4899',
  },
  {
    id: 'rh-sword-wood',
    slot: 'rightHand',
    name: '용사의 나무 검',
    description: '초보 모험가가 쓰는 가볍고 튼튼한 나무 검이에요.',
    price: 50,
    rarity: 'hero',
    primaryColor: '#B45309',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'rh-guitar',
    slot: 'rightHand',
    name: '락스타 일렉 기타',
    description: '신나는 음악을 연주하는 빨간 일렉 기타예요.',
    price: 70,
    rarity: 'hero',
    primaryColor: '#DC2626',
    secondaryColor: '#F8FAFC',
  },
  {
    id: 'rh-trophy',
    slot: 'rightHand',
    name: '황금 우승 트로피',
    description: '열심히 도전한 친구를 위한 반짝이는 우승컵이에요.',
    price: 95,
    rarity: 'legend',
    primaryColor: '#F59E0B',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'rh-sword-gold',
    slot: 'rightHand',
    name: '전설의 황금 검',
    description: '눈부신 빛을 내뿜는 전설의 황금 용사 검이에요.',
    price: 140,
    rarity: 'legend',
    primaryColor: '#F59E0B',
    secondaryColor: '#38BDF8',
  },

  // ==================== 왼손 방패·소품 (leftHand, 7종) ====================
  {
    id: 'lh-none',
    slot: 'leftHand',
    name: '빈손',
    description: '왼손을 가볍게 비워 두어요.',
    price: 0,
    rarity: 'basic',
    primaryColor: '#CBD5E1',
  },
  {
    id: 'lh-balloon',
    slot: 'leftHand',
    name: '하트 풍선',
    description: '두둥실 떠오르는 귀여운 빨간 하트 풍선이에요.',
    price: 20,
    rarity: 'cute',
    primaryColor: '#F43F5E',
    secondaryColor: '#FFE4E6',
  },
  {
    id: 'lh-bear',
    slot: 'leftHand',
    name: '귀여운 곰인형',
    description: '언제나 함께하는 포근한 갈색 곰인형 친구예요.',
    price: 35,
    rarity: 'cute',
    primaryColor: '#92400E',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'lh-book',
    slot: 'leftHand',
    name: '지혜의 마법 책',
    description: '펼치면 지혜가 쏙쏙 들어오는 신비한 책이에요.',
    price: 45,
    rarity: 'hero',
    primaryColor: '#2563EB',
    secondaryColor: '#FACC15',
  },
  {
    id: 'lh-shield-wood',
    slot: 'leftHand',
    name: '튼튼 나무 방패',
    description: '오답 공격도 끄떡없는 단단한 나무 방패예요.',
    price: 55,
    rarity: 'hero',
    primaryColor: '#A16207',
    secondaryColor: '#E2E8F0',
  },
  {
    id: 'lh-bag',
    slot: 'leftHand',
    name: '반짝 보물 주머니',
    description: '황금 코인이 짤랑짤랑 가득 든 보물 주머니예요.',
    price: 80,
    rarity: 'legend',
    primaryColor: '#D97706',
    secondaryColor: '#FDE047',
  },
  {
    id: 'lh-shield-star',
    slot: 'leftHand',
    name: '전설의 별빛 방패',
    description: '푸른 별빛이 감도는 전설의 수호 방패예요.',
    price: 130,
    rarity: 'legend',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FDE047',
  },
];

const SHOP_ITEM_MAP = new Map<string, ShopItem>(SHOP_ITEMS.map((item) => [item.id, item]));

const VALID_HATS: readonly StudentHat[] = [
  'none',
  'crown',
  'cat',
  'glasses',
  'wizard',
  'ribbon',
  'pirate',
  'astronaut-helmet',
  'dino',
];

function hatItemIdToStudentHat(itemId: string): StudentHat {
  const suffix = itemId.startsWith('hat-') ? itemId.slice(4) : itemId;
  return (VALID_HATS as readonly string[]).includes(suffix) ? (suffix as StudentHat) : 'none';
}

export function getShopItemById(itemId: string): ShopItem | undefined {
  return SHOP_ITEM_MAP.get(itemId);
}

/** 학생의 현재 장착 정보 반환 (기존 student.hat 필드와 하위 호환) */
export function getStudentEquipment(student: StudentProfile): AvatarEquipment {
  if (student.equipment) {
    return {
      hat: SHOP_ITEM_MAP.has(student.equipment.hat) ? student.equipment.hat : DEFAULT_EQUIPMENT.hat,
      top: SHOP_ITEM_MAP.has(student.equipment.top) ? student.equipment.top : DEFAULT_EQUIPMENT.top,
      bottom: SHOP_ITEM_MAP.has(student.equipment.bottom)
        ? student.equipment.bottom
        : DEFAULT_EQUIPMENT.bottom,
      rightHand: SHOP_ITEM_MAP.has(student.equipment.rightHand)
        ? student.equipment.rightHand
        : DEFAULT_EQUIPMENT.rightHand,
      leftHand: SHOP_ITEM_MAP.has(student.equipment.leftHand)
        ? student.equipment.leftHand
        : DEFAULT_EQUIPMENT.leftHand,
    };
  }

  const legacyHatId = student.hat ? `hat-${student.hat}` : DEFAULT_EQUIPMENT.hat;
  return {
    ...DEFAULT_EQUIPMENT,
    hat: SHOP_ITEM_MAP.has(legacyHatId) ? legacyHatId : DEFAULT_EQUIPMENT.hat,
  };
}

/** 학생의 보유 아이템 목록 반환 (기본 아이템 항상 포함, 중복 제거) */
export function getStudentOwnedItems(student: StudentProfile): string[] {
  const owned = new Set<string>(DEFAULT_OWNED_ITEMS);

  if (Array.isArray(student.ownedItemIds)) {
    for (const id of student.ownedItemIds) {
      if (SHOP_ITEM_MAP.has(id)) {
        owned.add(id);
      }
    }
  }

  if (student.hat) {
    const legacyHatId = `hat-${student.hat}`;
    if (SHOP_ITEM_MAP.has(legacyHatId)) {
      owned.add(legacyHatId);
    }
  }

  return Array.from(owned);
}

/** 학생의 보유 코인 반환 (미설정 시 기본 30코인) */
export function getStudentCoins(student: StudentProfile): number {
  if (typeof student.coins !== 'number' || !Number.isFinite(student.coins)) {
    return DEFAULT_STARTING_COINS;
  }
  return Math.max(0, Math.floor(student.coins));
}

/**
 * 게임 종료 점수에 따른 학생별 차등 코인 보상 계산
 * - 기본 참여 15 + 점수 비례 min(60, floor(score / 4)) + 순위 보너스(1등 +25, 2등 +15, 3등 +10)
 * - 동점일 경우 공동 순위 보너스 지급
 */
export function calculateCoinRewards(
  studentScores: Record<StudentId, number>,
): Record<StudentId, { coins: number; rank: 1 | 2 | 3 }> {
  const normalized: Record<StudentId, number> = {
    s1: Math.max(0, Number.isFinite(studentScores.s1) ? studentScores.s1 : 0),
    s2: Math.max(0, Number.isFinite(studentScores.s2) ? studentScores.s2 : 0),
    s3: Math.max(0, Number.isFinite(studentScores.s3) ? studentScores.s3 : 0),
  };

  const rankBonusMap: Record<1 | 2 | 3, number> = {
    1: 25,
    2: 15,
    3: 10,
  };

  const result = {} as Record<StudentId, { coins: number; rank: 1 | 2 | 3 }>;

  for (const id of STUDENT_IDS) {
    const myScore = normalized[id];
    const higherCount = STUDENT_IDS.filter((otherId) => normalized[otherId] > myScore).length;
    const rank = Math.min(3, higherCount + 1) as 1 | 2 | 3;
    const scoreBonus = Math.min(60, Math.floor(myScore / 4));
    const coins = 15 + scoreBonus + rankBonusMap[rank];
    result[id] = { coins, rank };
  }

  return result;
}

/** 계산된 코인 보상을 학생 프로필 배열에 불변 적용한다 */
export function applyCoinRewardsToStudents(
  students: StudentProfile[],
  rewards: Record<StudentId, { coins: number; rank: 1 | 2 | 3 }>,
): StudentProfile[] {
  return students.map((student) => {
    const reward = rewards[student.id];
    if (!reward) return student;
    return {
      ...student,
      coins: getStudentCoins(student) + Math.max(0, Math.floor(reward.coins)),
      ownedItemIds: getStudentOwnedItems(student),
      equipment: getStudentEquipment(student),
    };
  });
}

/**
 * 상점 아이템 구매 (코인 차감 + 보유 목록 추가 + 즉시 해당 슬롯 자동 장착)
 */
export function purchaseShopItem(
  student: StudentProfile,
  itemId: string,
): { ok: boolean; student: StudentProfile; reason?: string } {
  const item = SHOP_ITEM_MAP.get(itemId);
  if (!item) {
    return { ok: false, student, reason: '존재하지 않는 아이템이에요.' };
  }

  const owned = getStudentOwnedItems(student);
  if (owned.includes(item.id)) {
    return { ok: false, student, reason: '이미 가지고 있는 아이템이에요.' };
  }

  const currentCoins = getStudentCoins(student);
  if (currentCoins < item.price) {
    return { ok: false, student, reason: '코인이 부족해요.' };
  }

  const nextEquipment: AvatarEquipment = {
    ...getStudentEquipment(student),
    [item.slot]: item.id,
  };

  const nextStudent: StudentProfile = {
    ...student,
    coins: currentCoins - item.price,
    ownedItemIds: [...owned, item.id],
    equipment: nextEquipment,
    hat: item.slot === 'hat' ? hatItemIdToStudentHat(item.id) : student.hat,
  };

  return { ok: true, student: nextStudent };
}

/**
 * 보유 중인 아이템 장착 (hat 슬롯 장착 시 student.hat도 함께 동기화)
 */
export function equipShopItem(
  student: StudentProfile,
  itemId: string,
): { ok: boolean; student: StudentProfile; reason?: string } {
  const item = SHOP_ITEM_MAP.get(itemId);
  if (!item) {
    return { ok: false, student, reason: '존재하지 않는 아이템이에요.' };
  }

  const owned = getStudentOwnedItems(student);
  if (!owned.includes(item.id)) {
    return { ok: false, student, reason: '먼저 상점에서 구매해야 장착할 수 있어요.' };
  }

  const nextEquipment: AvatarEquipment = {
    ...getStudentEquipment(student),
    [item.slot]: item.id,
  };

  const nextStudent: StudentProfile = {
    ...student,
    ownedItemIds: owned,
    equipment: nextEquipment,
    hat: item.slot === 'hat' ? hatItemIdToStudentHat(item.id) : student.hat,
  };

  return { ok: true, student: nextStudent };
}
