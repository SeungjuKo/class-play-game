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

export const DEFAULT_EQUIPMENT: Record<ShopSlot, string> = {
  hat: 'hat-none',
  face: 'face-none',
  top: 'top-hoodie',
  bottom: 'bottom-shorts',
  rightHand: 'rh-none',
  leftHand: 'lh-none',
};

export const DEFAULT_OWNED_ITEMS: string[] = [
  'hat-none',
  'face-none',
  'top-hoodie',
  'bottom-shorts',
  'rh-none',
  'lh-none',
];

export const SHOP_SLOT_META: Record<ShopSlot, { label: string; shortLabel: string }> = {
  hat: { label: '모자·머리장식', shortLabel: '모자' },
  face: { label: '얼굴 꾸미기', shortLabel: '얼굴' },
  top: { label: '상의·원피스', shortLabel: '상의' },
  bottom: { label: '하의·치마', shortLabel: '하의' },
  rightHand: { label: '요술봉·오른손', shortLabel: '오른손' },
  leftHand: { label: '인형·왼손', shortLabel: '왼손' },
};

/** 우리반 아바타 상점 전체 카탈로그 (총 110종 — 입문 20~30코인·영웅·전설·신화급) */
export const SHOP_ITEMS: ShopItem[] = [
  // ==================== 모자 (hat, 14종) ====================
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
    price: 30,
    rarity: 'cute',
    primaryColor: '#EC4899',
    secondaryColor: '#FBCFE8',
  },
  {
    id: 'hat-glasses',
    slot: 'hat',
    name: '동글 안경',
    description: '똑똑한 박사님 느낌의 동글이 안경이에요.',
    price: 85,
    rarity: 'cute',
    primaryColor: '#1E293B',
    secondaryColor: '#93C5FD',
  },
  {
    id: 'hat-bunny',
    slot: 'hat',
    name: '깡총 토끼 귀',
    description: '귀가 쫑긋! 사랑스러운 하얀 토끼 머리띠예요.',
    price: 110,
    rarity: 'cute',
    primaryColor: '#F8FAFC',
    secondaryColor: '#F9A8D4',
  },
  {
    id: 'hat-cat',
    slot: 'hat',
    name: '고양이 귀',
    description: '야옹! 깜찍한 고양이 귀 머리띠예요.',
    price: 130,
    rarity: 'cute',
    primaryColor: '#F97316',
    secondaryColor: '#FED7AA',
  },
  {
    id: 'hat-dino',
    slot: 'hat',
    name: '공룡 후드',
    description: '크앙! 씩씩한 아기 공룡 후드 모자예요.',
    price: 190,
    rarity: 'hero',
    primaryColor: '#16A34A',
    secondaryColor: '#FACC15',
  },
  {
    id: 'hat-pirate',
    slot: 'hat',
    name: '해적 선장 모자',
    description: '보물섬을 누비는 멋진 해적 선장 모자예요.',
    price: 230,
    rarity: 'hero',
    primaryColor: '#1E293B',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'hat-unicorn',
    slot: 'hat',
    name: '무지개 유니콘 뿔',
    description: '반짝이는 무지개빛 유니콘 뿔 머리띠예요.',
    price: 270,
    rarity: 'hero',
    primaryColor: '#A855F7',
    secondaryColor: '#FDE047',
  },
  {
    id: 'hat-astronaut-helmet',
    slot: 'hat',
    name: '우주 헬멧',
    description: '별나라 로켓을 탈 때 쓰는 우주 비행사 헬멧이에요.',
    price: 310,
    rarity: 'hero',
    primaryColor: '#E2E8F0',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'hat-wizard',
    slot: 'hat',
    name: '별빛 마법사 모자',
    description: '반짝이는 별이 수놓인 신비한 마법사 모자예요.',
    price: 420,
    rarity: 'legend',
    primaryColor: '#6D28D9',
    secondaryColor: '#FDE047',
  },
  {
    id: 'hat-angel',
    slot: 'hat',
    name: '천사 빛날개 링',
    description: '머리 위에서 황금빛이 반짝이는 천사 후광이에요.',
    price: 520,
    rarity: 'legend',
    primaryColor: '#FDE047',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'hat-crown',
    slot: 'hat',
    name: '전설의 황금 왕관',
    description: '우리반 최고의 퀴즈 왕에게 어울리는 황금 왕관이에요.',
    price: 620,
    rarity: 'legend',
    primaryColor: '#F59E0B',
    secondaryColor: '#EF4444',
  },
  {
    id: 'hat-dragon',
    slot: 'hat',
    name: '불꽃 드래곤 투구',
    description: '전설 속 황금 용의 뿔이 솟은 최강 드래곤 투구예요.',
    price: 780,
    rarity: 'legend',
    primaryColor: '#DC2626',
    secondaryColor: '#FACC15',
  },
  {
    id: 'hat-galaxy-crown',
    slot: 'hat',
    name: '은하수 다이아 왕관',
    description: '우주 별빛 다이아몬드가 빛나는 초희귀 신화 왕관이에요.',
    price: 950,
    rarity: 'legend',
    primaryColor: '#38BDF8',
    secondaryColor: '#F472B6',
  },

  // ==================== 상의 (top, 13종) ====================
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
    price: 30,
    rarity: 'cute',
    primaryColor: '#EF4444',
    secondaryColor: '#FACC15',
  },
  {
    id: 'top-explorer',
    slot: 'top',
    name: '탐험가 조끼',
    description: '주머니가 잔뜩 달린 모험가 탐험 조끼예요.',
    price: 110,
    rarity: 'cute',
    primaryColor: '#B45309',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'top-chef',
    slot: 'top',
    name: '요리사 재킷',
    description: '맛있는 케이크와 빵을 만드는 꼬마 셰프 옷이에요.',
    price: 135,
    rarity: 'cute',
    primaryColor: '#F8FAFC',
    secondaryColor: '#EF4444',
  },
  {
    id: 'top-ninja',
    slot: 'top',
    name: '별빛 닌자 도복',
    description: '바람처럼 빠르게 움직이는 멋진 닌자 도복이에요.',
    price: 210,
    rarity: 'hero',
    primaryColor: '#1E293B',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'top-princess',
    slot: 'top',
    name: '반짝 공주 드레스',
    description: '별빛처럼 반짝이는 사랑스러운 드레스예요.',
    price: 250,
    rarity: 'hero',
    primaryColor: '#F472B6',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'top-space',
    slot: 'top',
    name: '우주비행사 상의',
    description: '우주 정거장 마크가 달린 멋진 우주복 상의예요.',
    price: 290,
    rarity: 'hero',
    primaryColor: '#F1F5F9',
    secondaryColor: '#2563EB',
  },
  {
    id: 'top-wizard',
    slot: 'top',
    name: '별빛 마법사 로브',
    description: '마법 에너지가 가득 담긴 보라빛 로브예요.',
    price: 440,
    rarity: 'legend',
    primaryColor: '#5B21B6',
    secondaryColor: '#FDE047',
  },
  {
    id: 'top-angel',
    slot: 'top',
    name: '천사 날개 망토',
    description: '등 뒤에 하얀 빛의 날개가 펼쳐지는 천사 옷이에요.',
    price: 540,
    rarity: 'legend',
    primaryColor: '#FFFFFF',
    secondaryColor: '#FDE047',
  },
  {
    id: 'top-knight',
    slot: 'top',
    name: '전설의 용사 갑옷',
    description: '우리반을 지키는 황금 문양 용사 갑옷이에요.',
    price: 620,
    rarity: 'legend',
    primaryColor: '#64748B',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'top-dragon',
    slot: 'top',
    name: '황금 드래곤 갑옷',
    description: '붉은 불꽃과 황금 비늘이 번쩍이는 드래곤 갑옷이에요.',
    price: 760,
    rarity: 'legend',
    primaryColor: '#B91C1C',
    secondaryColor: '#FACC15',
  },
  {
    id: 'top-galaxy',
    slot: 'top',
    name: '은하수 성운 수트',
    description: '밤하늘 별빛이 반짝이는 신비한 우주 수트예요.',
    price: 860,
    rarity: 'legend',
    primaryColor: '#312E81',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'top-rainbow-hero',
    slot: 'top',
    name: '무지개 슈퍼 히어로',
    description: '원촌게임방 최고 영웅만 입는 초희귀 무지개 망토예요.',
    price: 980,
    rarity: 'legend',
    primaryColor: '#F43F5E',
    secondaryColor: '#FACC15',
  },

  // ==================== 하의 (bottom, 12종) ====================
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
    price: 30,
    rarity: 'cute',
    primaryColor: '#1D4ED8',
    secondaryColor: '#93C5FD',
  },
  {
    id: 'bottom-track',
    slot: 'bottom',
    name: '달리기 트랙 팬츠',
    description: '바람처럼 빠르게 달릴 수 있는 줄무늬 바지예요.',
    price: 95,
    rarity: 'cute',
    primaryColor: '#0F172A',
    secondaryColor: '#22C55E',
  },
  {
    id: 'bottom-overalls',
    slot: 'bottom',
    name: '귀여운 멜빵 바지',
    description: '노란 단추가 포인트인 깜찍한 멜빵 바지예요.',
    price: 130,
    rarity: 'cute',
    primaryColor: '#2563EB',
    secondaryColor: '#FACC15',
  },
  {
    id: 'bottom-ninja',
    slot: 'bottom',
    name: '닌자 번개 슈즈',
    description: '소리 없이 쌩쌩 달리는 닌자 바지와 신발이에요.',
    price: 190,
    rarity: 'hero',
    primaryColor: '#1E293B',
    secondaryColor: '#FACC15',
  },
  {
    id: 'bottom-skirt',
    slot: 'bottom',
    name: '별빛 주름 치마',
    description: '빙글빙글 돌면 별이 반짝이는 주름 치마예요.',
    price: 220,
    rarity: 'hero',
    primaryColor: '#EC4899',
    secondaryColor: '#FDE047',
  },
  {
    id: 'bottom-space',
    slot: 'bottom',
    name: '우주 부츠 바지',
    description: '달 위에서도 붕붕 점프하는 우주 부츠 바지예요.',
    price: 260,
    rarity: 'hero',
    primaryColor: '#CBD5E1',
    secondaryColor: '#0284C7',
  },
  {
    id: 'bottom-roller',
    slot: 'bottom',
    name: '네온 롤러스케이트',
    description: '바퀴에서 네온 빛이 반짝이는 초고속 스케이트예요.',
    price: 310,
    rarity: 'hero',
    primaryColor: '#EC4899',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'bottom-knight',
    slot: 'bottom',
    name: '용사 강철 부츠',
    description: '어떤 장애물도 거뜬히 넘는 용사의 강철 부츠예요.',
    price: 430,
    rarity: 'legend',
    primaryColor: '#475569',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'bottom-angel',
    slot: 'bottom',
    name: '구름 날개 부츠',
    description: '폭신한 구름 위를 걷는 듯한 천사 날개 부츠예요.',
    price: 520,
    rarity: 'legend',
    primaryColor: '#F8FAFC',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'bottom-dragon',
    slot: 'bottom',
    name: '드래곤 불꽃 부츠',
    description: '걸을 때마다 황금 불꽃이 뿜어지는 드래곤 부츠예요.',
    price: 680,
    rarity: 'legend',
    primaryColor: '#DC2626',
    secondaryColor: '#FACC15',
  },
  {
    id: 'bottom-galaxy',
    slot: 'bottom',
    name: '은하수 호버 부츠',
    description: '별빛 에너지로 둥실 떠다니는 초희귀 우주 부츠예요.',
    price: 840,
    rarity: 'legend',
    primaryColor: '#312E81',
    secondaryColor: '#38BDF8',
  },

  // ==================== 오른손 무기·소품 (rightHand, 13종) ====================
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
    price: 30,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#F59E0B',
  },
  {
    id: 'rh-brush',
    slot: 'rightHand',
    name: '무지개 붓',
    description: '무지개색 그림을 쓱쓱 그리는 마법 붓이에요.',
    price: 95,
    rarity: 'cute',
    primaryColor: '#A855F7',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'rh-lollipop',
    slot: 'rightHand',
    name: '무지개 대왕 사탕',
    description: '빙글빙글 달콤한 초대형 무지개 막대사탕이에요.',
    price: 125,
    rarity: 'cute',
    primaryColor: '#F43F5E',
    secondaryColor: '#FACC15',
  },
  {
    id: 'rh-wand',
    slot: 'rightHand',
    name: '별빛 요술봉',
    description: '반짝! 정답을 부르는 황금 별 요술봉이에요.',
    price: 185,
    rarity: 'hero',
    primaryColor: '#FACC15',
    secondaryColor: '#EC4899',
  },
  {
    id: 'rh-sword-wood',
    slot: 'rightHand',
    name: '용사의 나무 검',
    description: '초보 모험가가 쓰는 가볍고 튼튼한 나무 검이에요.',
    price: 210,
    rarity: 'hero',
    primaryColor: '#B45309',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'rh-hammer',
    slot: 'rightHand',
    name: '장난감 뿅망치',
    description: '뿅! 신나게 통통 튀는 커다란 빨간 뿅망치예요.',
    price: 245,
    rarity: 'hero',
    primaryColor: '#EF4444',
    secondaryColor: '#FACC15',
  },
  {
    id: 'rh-guitar',
    slot: 'rightHand',
    name: '락스타 일렉 기타',
    description: '신나는 음악을 연주하는 빨간 일렉 기타예요.',
    price: 300,
    rarity: 'hero',
    primaryColor: '#DC2626',
    secondaryColor: '#F8FAFC',
  },
  {
    id: 'rh-trophy',
    slot: 'rightHand',
    name: '황금 우승 트로피',
    description: '열심히 도전한 친구를 위한 반짝이는 우승컵이에요.',
    price: 450,
    rarity: 'legend',
    primaryColor: '#F59E0B',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'rh-lightsaber',
    slot: 'rightHand',
    name: '네온 광선검',
    description: '위잉~ 푸른 레이저 빛이 뿜어지는 미래 광선검이에요.',
    price: 540,
    rarity: 'legend',
    primaryColor: '#38BDF8',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'rh-sword-gold',
    slot: 'rightHand',
    name: '전설의 황금 검',
    description: '눈부신 빛을 내뿜는 전설의 황금 용사 검이에요.',
    price: 650,
    rarity: 'legend',
    primaryColor: '#F59E0B',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'rh-dragon-staff',
    slot: 'rightHand',
    name: '불꽃 드래곤 지팡이',
    description: '붉은 보석이 빛나는 전설의 드래곤 마법 지팡이예요.',
    price: 780,
    rarity: 'legend',
    primaryColor: '#DC2626',
    secondaryColor: '#FACC15',
  },
  {
    id: 'rh-galaxy-blade',
    slot: 'rightHand',
    name: '은하수 전설의 검',
    description: '우주 별빛이 깃든 초희귀 신화급 다이아몬드 검이에요.',
    price: 940,
    rarity: 'legend',
    primaryColor: '#6366F1',
    secondaryColor: '#38BDF8',
  },

  // ==================== 왼손 방패·소품 (leftHand, 12종) ====================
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
    price: 30,
    rarity: 'cute',
    primaryColor: '#F43F5E',
    secondaryColor: '#FFE4E6',
  },
  {
    id: 'lh-donut',
    slot: 'leftHand',
    name: '딸기 도넛 튜브',
    description: '스프링클이 톡톡 뿌려진 귀여운 딸기 도넛이에요.',
    price: 100,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'lh-bear',
    slot: 'leftHand',
    name: '귀여운 곰인형',
    description: '언제나 함께하는 포근한 갈색 곰인형 친구예요.',
    price: 130,
    rarity: 'cute',
    primaryColor: '#92400E',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'lh-book',
    slot: 'leftHand',
    name: '지혜의 마법 책',
    description: '펼치면 지혜가 쏙쏙 들어오는 신비한 책이에요.',
    price: 190,
    rarity: 'hero',
    primaryColor: '#2563EB',
    secondaryColor: '#FACC15',
  },
  {
    id: 'lh-shield-wood',
    slot: 'leftHand',
    name: '튼튼 나무 방패',
    description: '오답 공격도 끄떡없는 단단한 나무 방패예요.',
    price: 230,
    rarity: 'hero',
    primaryColor: '#A16207',
    secondaryColor: '#E2E8F0',
  },
  {
    id: 'lh-cat-plush',
    slot: 'leftHand',
    name: '황금 고양이 인형',
    description: '행운을 불러다 주는 반짝반짝 황금 고양이 인형이에요.',
    price: 280,
    rarity: 'hero',
    primaryColor: '#FACC15',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'lh-bag',
    slot: 'leftHand',
    name: '반짝 보물 주머니',
    description: '황금 코인이 짤랑짤랑 가득 든 보물 주머니예요.',
    price: 420,
    rarity: 'legend',
    primaryColor: '#D97706',
    secondaryColor: '#FDE047',
  },
  {
    id: 'lh-crystal-orb',
    slot: 'leftHand',
    name: '신비한 수정구슬',
    description: '미래가 보이는 영롱한 보라빛 마법 수정구슬이에요.',
    price: 510,
    rarity: 'legend',
    primaryColor: '#A855F7',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'lh-shield-star',
    slot: 'leftHand',
    name: '전설의 별빛 방패',
    description: '푸른 별빛이 감도는 전설의 수호 방패예요.',
    price: 620,
    rarity: 'legend',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FDE047',
  },
  {
    id: 'lh-dragon-shield',
    slot: 'leftHand',
    name: '드래곤 황금 방패',
    description: '용의 불꽃을 막아내는 황금빛 드래곤 방패예요.',
    price: 750,
    rarity: 'legend',
    primaryColor: '#B91C1C',
    secondaryColor: '#FACC15',
  },
  {
    id: 'lh-phoenix-wing',
    slot: 'leftHand',
    name: '불사조 빛의 방패',
    description: '눈부신 불사조 날개가 빛나는 초희귀 신화 방패예요.',
    price: 900,
    rarity: 'legend',
    primaryColor: '#F97316',
    secondaryColor: '#FEF08A',
  },

  // ==================== 얼굴 꾸미기 악세사리 (face, 기본 1 + 20종) ====================
  {
    id: 'face-none',
    slot: 'face',
    name: '기본 맨얼굴',
    description: '맑고 깔끔한 기본 얼굴이에요.',
    price: 0,
    rarity: 'basic',
    primaryColor: '#CBD5E1',
  },
  {
    id: 'face-heart-glasses',
    slot: 'face',
    name: '핑크 하트 안경',
    description: '사랑스러운 하트 모양 분홍 안경이에요.',
    price: 55,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#FBCFE8',
  },
  {
    id: 'face-star-glasses',
    slot: 'face',
    name: '반짝 별빛 안경',
    description: '별 모양 테두리가 톡톡 빛나는 노란 안경이에요.',
    price: 65,
    rarity: 'cute',
    primaryColor: '#FACC15',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'face-round-glasses',
    slot: 'face',
    name: '동글 공부 안경',
    description: '똑똑하고 귀여운 동그란 금테 안경이에요.',
    price: 50,
    rarity: 'cute',
    primaryColor: '#D97706',
    secondaryColor: '#BAE6FD',
  },
  {
    id: 'face-cat-glasses',
    slot: 'face',
    name: '냥이 뿔테 안경',
    description: '고양이 귀가 달린 깜찍한 라벤더 안경이에요.',
    price: 70,
    rarity: 'cute',
    primaryColor: '#A855F7',
    secondaryColor: '#E9D5FF',
  },
  {
    id: 'face-sun-glasses',
    slot: 'face',
    name: '무지개 선글라스',
    description: '반짝반짝 멋진 파스텔 선글라스예요.',
    price: 85,
    rarity: 'hero',
    primaryColor: '#0EA5E9',
    secondaryColor: '#F472B6',
  },
  {
    id: 'face-blush-peach',
    slot: 'face',
    name: '복숭아 볼터치',
    description: '발그레 복숭아빛 사랑스러운 볼터치예요.',
    price: 20,
    rarity: 'cute',
    primaryColor: '#FDA4AF',
    secondaryColor: '#FFE4E6',
  },
  {
    id: 'face-blush-heart',
    slot: 'face',
    name: '하트 스티커 볼',
    description: '양 볼에 분홍 하트 스티커를 콕 붙였어요.',
    price: 45,
    rarity: 'cute',
    primaryColor: '#EC4899',
    secondaryColor: '#FBCFE8',
  },
  {
    id: 'face-blush-star',
    slot: 'face',
    name: '반짝 별 스티커',
    description: '볼 옆에 반짝이는 황금 별 스티커예요.',
    price: 45,
    rarity: 'cute',
    primaryColor: '#FACC15',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'face-bandaid',
    slot: 'face',
    name: '하트 반창고',
    description: '콧등에 붙인 장난꾸러기 핑크 반창고예요.',
    price: 25,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'face-freckles',
    slot: 'face',
    name: '귀염 주근깨',
    description: '동화 속 주인공 같은 톡톡 주근깨예요.',
    price: 25,
    rarity: 'cute',
    primaryColor: '#D97706',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'face-butterfly-mask',
    slot: 'face',
    name: '요정 나비 가면',
    description: '무도회 공주님 같은 보라 나비 가면이에요.',
    price: 120,
    rarity: 'hero',
    primaryColor: '#A855F7',
    secondaryColor: '#F472B6',
  },
  {
    id: 'face-cat-whiskers',
    slot: 'face',
    name: '야옹 고양이 수염',
    description: '귀여운 고양이 코와 수염 페이스 페인팅이에요.',
    price: 55,
    rarity: 'cute',
    primaryColor: '#1E293B',
    secondaryColor: '#FB7185',
  },
  {
    id: 'face-bunny-nose',
    slot: 'face',
    name: '깡총 토끼 코',
    description: '분홍 토끼 코와 뽀송한 볼 수염이에요.',
    price: 55,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'face-flower-cheek',
    slot: 'face',
    name: '벚꽃 볼 페인팅',
    description: '양 볼에 분홍 벚꽃잎이 살포시 앉았어요.',
    price: 75,
    rarity: 'cute',
    primaryColor: '#F9A8D4',
    secondaryColor: '#FACC15',
  },
  {
    id: 'face-rainbow-cheek',
    slot: 'face',
    name: '무지개 볼 페인팅',
    description: '알록달록 무지개를 양 볼에 그려 넣었어요.',
    price: 80,
    rarity: 'hero',
    primaryColor: '#38BDF8',
    secondaryColor: '#FACC15',
  },
  {
    id: 'face-monocle',
    slot: 'face',
    name: '꼬마 탐정 외알안경',
    description: '황금 사슬이 달린 반짝 외알 안경이에요.',
    price: 95,
    rarity: 'hero',
    primaryColor: '#F59E0B',
    secondaryColor: '#BAE6FD',
  },
  {
    id: 'face-pearl-drop',
    slot: 'face',
    name: '진주 반짝 스티커',
    description: '눈 밑에 반짝이는 하얀 진주 보석 스티커예요.',
    price: 90,
    rarity: 'hero',
    primaryColor: '#F8FAFC',
    secondaryColor: '#38BDF8',
  },
  {
    id: 'face-crystal-bindi',
    slot: 'face',
    name: '보석 이마 장식',
    description: '이마 중앙에서 빛나는 하트 루비 보석이에요.',
    price: 110,
    rarity: 'hero',
    primaryColor: '#EC4899',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'face-music-cheek',
    slot: 'face',
    name: '음표 반짝 스티커',
    description: '노래 좋아하는 친구를 위한 핑크 음표 스티커예요.',
    price: 60,
    rarity: 'cute',
    primaryColor: '#8B5CF6',
    secondaryColor: '#F472B6',
  },
  {
    id: 'face-angel-blush',
    slot: 'face',
    name: '천사 날개 볼 스티커',
    description: '하얀 미니 천사 날개가 양 볼에 반짝여요.',
    price: 130,
    rarity: 'legend',
    primaryColor: '#FFFFFF',
    secondaryColor: '#7DD3FC',
  },

  // ==================== 여아 인기 사랑스러운 아이템 대폭 추가 (25종) ====================
  // 모자·머리장식 5종
  {
    id: 'hat-flower-crown',
    slot: 'hat',
    name: '요정 벚꽃 화관',
    description: '분홍·노랑 꽃들이 빙 둘러 피어난 화관이에요.',
    price: 95,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#4ADE80',
  },
  {
    id: 'hat-tiara',
    slot: 'hat',
    name: '공주 보석 티아라',
    description: '하트 보석이 반짝이는 동화 속 공주 티아라예요.',
    price: 150,
    rarity: 'hero',
    primaryColor: '#FACC15',
    secondaryColor: '#EC4899',
  },
  {
    id: 'hat-strawberry-beret',
    slot: 'hat',
    name: '딸기 리본 베레모',
    description: '달콤한 빨간 딸기 장식이 달린 베레모예요.',
    price: 110,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#4ADE80',
  },
  {
    id: 'hat-angel-halo',
    slot: 'hat',
    name: '반짝 천사 링',
    description: '머리 위에서 동동 떠 빛나는 황금 천사 링이에요.',
    price: 180,
    rarity: 'legend',
    primaryColor: '#FEF08A',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'hat-butterfly-clip',
    slot: 'hat',
    name: '나비 리본 핀',
    description: '하늘하늘 보라 나비가 머리 위에 사뿐히 앉았어요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#C084FC',
    secondaryColor: '#FBCFE8',
  },
  // 상의·원피스 5종
  {
    id: 'top-pink-dress',
    slot: 'top',
    name: '핑크 프릴 원피스',
    description: '리본과 레이스가 달린 사랑스러운 핑크 원피스예요.',
    price: 120,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'top-fairy-dress',
    slot: 'top',
    name: '라벤더 요정 드레스',
    description: '별빛이 반짝이는 연보라 요정 드레스예요.',
    price: 165,
    rarity: 'hero',
    primaryColor: '#C084FC',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'top-strawberry-cardigan',
    slot: 'top',
    name: '딸기 크림 가디건',
    description: '하얀 블라우스 위에 딸기 니트 가디건을 걸쳤어요.',
    price: 95,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#FFF1F2',
  },
  {
    id: 'top-sailor-ribbon',
    slot: 'top',
    name: '세일러 리본 블라우스',
    description: '커다란 하늘색 리본이 포인트인 세일러복이에요.',
    price: 115,
    rarity: 'cute',
    primaryColor: '#38BDF8',
    secondaryColor: '#FFFFFF',
  },
  {
    id: 'top-pastel-knit',
    slot: 'top',
    name: '민트 하트 니트',
    description: '포근한 파스텔 민트색에 하트 무늬가 들어있어요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#34D399',
    secondaryColor: '#FBCFE8',
  },
  // 하의·치마 5종
  {
    id: 'bottom-pink-tutu',
    slot: 'bottom',
    name: '핑크 발레 튜튜 치마',
    description: '풍성하고 폭신한 발레리나 핑크 튜튜 치마예요.',
    price: 110,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#FCE7F3',
  },
  {
    id: 'bottom-lace-skirt',
    slot: 'bottom',
    name: '하얀 레이스 프릴 치마',
    description: '어떤 상의에도 찰떡인 순백 레이스 치마예요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#FFFFFF',
    secondaryColor: '#BAE6FD',
  },
  {
    id: 'bottom-star-pleats',
    slot: 'bottom',
    name: '별빛 주름 치마',
    description: '황금 별 무늬가 반짝이는 연보라 주름 치마예요.',
    price: 130,
    rarity: 'hero',
    primaryColor: '#A78BFA',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'bottom-heart-overall',
    slot: 'bottom',
    name: '딸기 멜빵 치마',
    description: '귀여운 하트 주머니가 달린 분홍 멜빵 치마예요.',
    price: 105,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#FFE4E6',
  },
  {
    id: 'bottom-rainbow-skirt',
    slot: 'bottom',
    name: '무지개 요정 치마',
    description: '빙글 돌면 무지개빛으로 반짝이는 요정 치마예요.',
    price: 175,
    rarity: 'legend',
    primaryColor: '#38BDF8',
    secondaryColor: '#F472B6',
  },
  // 오른손 소품 5종
  {
    id: 'rh-heart-wand',
    slot: 'rightHand',
    name: '핑크 하트 요술봉',
    description: '반짝반짝 사랑의 마법을 부리는 하트 요술봉이에요.',
    price: 135,
    rarity: 'hero',
    primaryColor: '#EC4899',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'rh-flower-bouquet',
    slot: 'rightHand',
    name: '봄꽃 꽃다발',
    description: '향기로운 튤립과 장미가 가득한 꽃다발이에요.',
    price: 90,
    rarity: 'cute',
    primaryColor: '#FB7185',
    secondaryColor: '#4ADE80',
  },
  {
    id: 'rh-strawberry-icecream',
    slot: 'rightHand',
    name: '딸기 소프트 아이스크림',
    description: '달콤한 딸기·바닐라 2단 아이스크림 콘이에요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#F472B6',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'rh-ribbon-mic',
    slot: 'rightHand',
    name: '아이돌 리본 마이크',
    description: '반짝이는 리본이 달린 무대 위 스타 마이크예요.',
    price: 145,
    rarity: 'hero',
    primaryColor: '#A855F7',
    secondaryColor: '#F472B6',
  },
  {
    id: 'rh-rainbow-ribbon',
    slot: 'rightHand',
    name: '무지개 리본체조 봉',
    description: '휘두르면 무지개 리본이 춤추는 체조 봉이에요.',
    price: 160,
    rarity: 'legend',
    primaryColor: '#38BDF8',
    secondaryColor: '#FACC15',
  },
  // 왼손 소품 5종
  {
    id: 'lh-bunny-plush',
    slot: 'leftHand',
    name: '핑크 토끼 애착인형',
    description: '폭신폭신 귀가 긴 분홍 토끼 인형이에요.',
    price: 105,
    rarity: 'cute',
    primaryColor: '#FBCFE8',
    secondaryColor: '#F472B6',
  },
  {
    id: 'lh-bear-plush',
    slot: 'leftHand',
    name: '크림 곰돌이 인형',
    description: '리본을 맨 포근한 크림색 곰돌이 인형이에요.',
    price: 105,
    rarity: 'cute',
    primaryColor: '#FDE68A',
    secondaryColor: '#FB7185',
  },
  {
    id: 'lh-ribbon-bag',
    slot: 'leftHand',
    name: '하트 리본 미니백',
    description: '공주님 외출 필수품 핑크 리본 미니백이에요.',
    price: 30,
    rarity: 'cute',
    primaryColor: '#EC4899',
    secondaryColor: '#FEF08A',
  },
  {
    id: 'lh-magic-mirror',
    slot: 'leftHand',
    name: '반짝 요정 손거울',
    description: '황금 장식이 달린 신비한 요정 손거울이에요.',
    price: 140,
    rarity: 'hero',
    primaryColor: '#FACC15',
    secondaryColor: '#BAE6FD',
  },
  {
    id: 'lh-flower-basket',
    slot: 'leftHand',
    name: '꽃 가득 피크닉 바구니',
    description: '알록달록 꽃이 한가득 담긴 소풍 바구니예요.',
    price: 120,
    rarity: 'cute',
    primaryColor: '#F59E0B',
    secondaryColor: '#F472B6',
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
      face:
        student.equipment.face && SHOP_ITEM_MAP.has(student.equipment.face)
          ? student.equipment.face
          : DEFAULT_EQUIPMENT.face,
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
