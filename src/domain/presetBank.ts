import { GRADE1_SEM2_MATH_SETS } from './grade1Sem2Math';
import type { QuizSet } from './types';

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

/** 아날로그 시계 SVG DataURL 생성 (정확한 시침·분침 각도 계산) */
function makeClockSvg(hour: number, minute: number, bgColor = '#F0FDF4'): string {
  const cx = 180;
  const cy = 90;
  const hourAngleRad = ((((hour % 12) + minute / 60) * 30 - 90) * Math.PI) / 180;
  const minAngleRad = ((minute * 6 - 90) * Math.PI) / 180;

  const hx = (cx + Math.cos(hourAngleRad) * 36).toFixed(1);
  const hy = (cy + Math.sin(hourAngleRad) * 36).toFixed(1);
  const mx = (cx + Math.cos(minAngleRad) * 52).toFixed(1);
  const my = (cy + Math.sin(minAngleRad) * 52).toFixed(1);

  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="${bgColor}"/>
  <circle cx="${cx}" cy="${cy}" r="72" fill="#FFFFFF" stroke="#15803D" stroke-width="5"/>
  <g fill="#0F172A" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">
    <text x="180" y="36">12</text>
    <text x="208" y="44">1</text>
    <text x="228" y="64">2</text>
    <text x="236" y="95">3</text>
    <text x="228" y="124">4</text>
    <text x="208" y="144">5</text>
    <text x="180" y="153">6</text>
    <text x="152" y="144">7</text>
    <text x="132" y="124">8</text>
    <text x="124" y="95">9</text>
    <text x="132" y="64">10</text>
    <text x="152" y="44">11</text>
  </g>
  <line x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke="#EF4444" stroke-width="6" stroke-linecap="round"/>
  <line x1="${cx}" y1="${cy}" x2="${mx}" y2="${my}" stroke="#2563EB" stroke-width="4" stroke-linecap="round"/>
  <circle cx="${cx}" cy="${cy}" r="5.5" fill="#0F172A"/>
</svg>
`);
}

/** 덧셈 그림: 파란 사탕 3개 + 빨간 사탕 4개 */
const ADD_CANDIES_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#EFF6FF"/>
  <g fill="#3B82F6" stroke="#1D4ED8" stroke-width="2.5">
    <circle cx="52" cy="90" r="20"/>
    <circle cx="102" cy="90" r="20"/>
    <circle cx="152" cy="90" r="20"/>
  </g>
  <text x="190" y="100" fill="#334155" font-family="sans-serif" font-size="30" font-weight="bold" text-anchor="middle">+</text>
  <g fill="#F43F5E" stroke="#BE123C" stroke-width="2.5">
    <circle cx="228" cy="64" r="20"/>
    <circle cx="278" cy="64" r="20"/>
    <circle cx="228" cy="116" r="20"/>
    <circle cx="278" cy="116" r="20"/>
  </g>
</svg>
`);

/** 뺄셈 그림: 별 7개 중 2개에 X 표시 */
const SUB_STARS_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#FEFCE8"/>
  <g fill="#FACC15" stroke="#CA8A04" stroke-width="2.5">
    <circle cx="50" cy="90" r="20"/>
    <circle cx="96" cy="90" r="20"/>
    <circle cx="142" cy="90" r="20"/>
    <circle cx="188" cy="90" r="20"/>
    <circle cx="234" cy="90" r="20"/>
    <circle cx="280" cy="90" r="20" opacity="0.45"/>
    <circle cx="326" cy="90" r="20" opacity="0.45"/>
  </g>
  <g stroke="#DC2626" stroke-width="4" stroke-linecap="round">
    <line x1="266" y1="76" x2="294" y2="104"/>
    <line x1="294" y1="76" x2="266" y2="104"/>
    <line x1="312" y1="76" x2="340" y2="104"/>
    <line x1="340" y1="76" x2="312" y2="104"/>
  </g>
</svg>
`);

const PRESET_UPDATED_AT = 1740000000000;

/**
 * 초등학교 1~2학년 교과서 단원별 내장 문제 은행 (6개 단원, 총 38문항)
 */
export const PRESET_QUIZ_BANK: QuizSet[] = [
  {
    id: 'preset-g1-math-numbers9',
    title: '[1학년 수학] 9까지의 수와 가르기·모으기',
    subject: '1학년 수학',
    updatedAt: PRESET_UPDATED_AT,
    questions: [
      {
        id: 'p1-q1',
        type: 'ox',
        prompt: '7은 5보다 큰 수예요. 맞으면 O, 틀리면 X!',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'p1-q2',
        type: 'multiple',
        prompt: '6을 가르기 했을 때 알맞은 짝은 어느 것일까요?',
        options: ['2와 3', '2와 4', '3과 4', '1과 6'],
        correctAnswer: '1',
      },
      {
        id: 'p1-q3',
        type: 'number',
        prompt: '4와 5를 모으면 어떤 수가 될까요?',
        options: [],
        correctAnswer: '9',
      },
      {
        id: 'p1-q4',
        type: 'multiple',
        prompt: '8보다 1 작은 수는 얼마일까요?',
        options: ['6', '7', '8', '9'],
        correctAnswer: '1',
      },
      {
        id: 'p1-q5',
        type: 'ox',
        prompt: '9를 3과 5로 가르기 할 수 있어요.',
        options: ['O', 'X'],
        correctAnswer: 'X',
      },
      {
        id: 'p1-q6',
        type: 'number',
        prompt: '7을 2와 몇으로 가르기 할 수 있을까요?',
        options: [],
        correctAnswer: '5',
      },
    ],
  },
  {
    id: 'preset-g1-math-addsub',
    title: '[1학년 수학] 덧셈과 뺄셈 기초',
    subject: '1학년 수학',
    updatedAt: PRESET_UPDATED_AT,
    questions: [
      {
        id: 'p2-q1',
        type: 'image',
        prompt: '파란 사탕 3개와 빨간 사탕 4개를 모으면 모두 몇 개일까요?',
        imageDataUrl: ADD_CANDIES_SVG,
        options: ['5개', '6개', '7개', '8개'],
        correctAnswer: '2',
      },
      {
        id: 'p2-q2',
        type: 'number',
        prompt: '5 + 4는 얼마일까요? 숫자 패드로 눌러 보세요!',
        options: [],
        correctAnswer: '9',
      },
      {
        id: 'p2-q3',
        type: 'image',
        prompt: '동그라미 7개에서 2개를 빼면 몇 개가 남을까요?',
        imageDataUrl: SUB_STARS_SVG,
        options: ['3개', '4개', '5개', '6개'],
        correctAnswer: '2',
      },
      {
        id: 'p2-q4',
        type: 'multiple',
        prompt: '8 - 3의 값과 같은 식은 어느 것일까요?',
        options: ['2 + 2', '1 + 4', '3 + 3', '9 - 2'],
        correctAnswer: '1',
      },
      {
        id: 'p2-q5',
        type: 'number',
        prompt: '10 - 6은 얼마일까요?',
        options: [],
        correctAnswer: '4',
      },
      {
        id: 'p2-q6',
        type: 'multiple',
        prompt: '연필이 6자루 있었는데 2자루를 더 받았어요. 모두 몇 자루일까요?',
        options: ['4자루', '7자루', '8자루', '9자루'],
        correctAnswer: '2',
      },
    ],
  },
  {
    id: 'preset-g1-korean-words',
    title: '[1학년 국어] 바른 낱말과 받침 탐험',
    subject: '1학년 국어',
    updatedAt: PRESET_UPDATED_AT,
    questions: [
      {
        id: 'p3-q1',
        type: 'ox',
        prompt: '"나비"라는 낱말에는 받침이 없어요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'p3-q2',
        type: 'multiple',
        prompt: '받침이 있는 낱말은 어느 것일까요?',
        options: ['바다', '오리', '수박', '포도'],
        correctAnswer: '2',
      },
      {
        id: 'p3-q3',
        type: 'multiple',
        prompt: '글자의 뜻과 짝이 바르게 이어진 것은 무엇일까요?',
        options: ['사자 - 날아다녀요', '고래 - 바다에 살아요', '개미 - 아주 커요', '토끼 - 물속에서 숨 쉬어요'],
        correctAnswer: '1',
      },
      {
        id: 'p3-q4',
        type: 'ox',
        prompt: '"가방"과 "연필"은 모두 받침이 들어간 낱말이에요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'p3-q5',
        type: 'multiple',
        prompt: '보기 중 첫소리(초성)가 "ㄱ"으로 시작하는 낱말은?',
        options: ['구름', '나무', '다리', '모자'],
        correctAnswer: '0',
      },
      {
        id: 'p3-q6',
        type: 'multiple',
        prompt: '친구가 나에게 선물을 주었을 때 하는 고운 말은?',
        options: ['미안해', '고마워', '잘 자', '안녕'],
        correctAnswer: '1',
      },
    ],
  },
  {
    id: 'preset-g2-math-clock',
    title: '[2학년 수학] 시계 보기와 시각 알기',
    subject: '2학년 수학',
    updatedAt: PRESET_UPDATED_AT,
    questions: [
      {
        id: 'p4-q1',
        type: 'image',
        prompt: '시계가 가리키는 시각은 몇 시일까요?',
        imageDataUrl: makeClockSvg(2, 0, '#F0FDF4'),
        options: ['1시 정각', '2시 정각', '3시 정각', '12시 10분'],
        correctAnswer: '1',
      },
      {
        id: 'p4-q2',
        type: 'image',
        prompt: '긴바늘이 6을 가리키고 있어요. 몇 시 몇 분일까요?',
        imageDataUrl: makeClockSvg(5, 30, '#EFF6FF'),
        options: ['5시 정각', '5시 30분', '6시 25분', '6시 30분'],
        correctAnswer: '1',
      },
      {
        id: 'p4-q3',
        type: 'image',
        prompt: '그림 속 시계는 몇 시 몇 분을 나타낼까요?',
        imageDataUrl: makeClockSvg(8, 15, '#FEFCE8'),
        options: ['3시 40분', '8시 3분', '8시 15분', '9시 15분'],
        correctAnswer: '2',
      },
      {
        id: 'p4-q4',
        type: 'ox',
        prompt: '1시간은 60분과 같아요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'p4-q5',
        type: 'image',
        prompt: '긴바늘이 9에 있어요! 시계가 가리키는 시각은?',
        imageDataUrl: makeClockSvg(10, 45, '#FDF2F8'),
        options: ['9시 50분', '10시 45분', '11시 45분', '10시 9분'],
        correctAnswer: '1',
      },
      {
        id: 'p4-q6',
        type: 'number',
        prompt: '하루는 모두 몇 시간일까요? 숫자로 입력해 보세요!',
        options: [],
        correctAnswer: '24',
      },
    ],
  },
  {
    id: 'preset-g2-math-gugudan',
    title: '[2학년 수학] 구구단 2~9단 마스터',
    subject: '2학년 수학',
    updatedAt: PRESET_UPDATED_AT,
    questions: [
      {
        id: 'p5-q1',
        type: 'multiple',
        prompt: '2 × 8은 얼마일까요?',
        options: ['14', '16', '18', '20'],
        correctAnswer: '1',
      },
      {
        id: 'p5-q2',
        type: 'number',
        prompt: '3 × 9는 얼마일까요?',
        options: [],
        correctAnswer: '27',
      },
      {
        id: 'p5-q3',
        type: 'multiple',
        prompt: '4 × 6의 값은 얼마일까요?',
        options: ['20', '22', '24', '28'],
        correctAnswer: '2',
      },
      {
        id: 'p5-q4',
        type: 'number',
        prompt: '5 × 7은 얼마일까요?',
        options: [],
        correctAnswer: '35',
      },
      {
        id: 'p5-q5',
        type: 'multiple',
        prompt: '6 × 8은 얼마일까요?',
        options: ['42', '46', '48', '54'],
        correctAnswer: '2',
      },
      {
        id: 'p5-q6',
        type: 'number',
        prompt: '7 × 7은 얼마일까요?',
        options: [],
        correctAnswer: '49',
      },
      {
        id: 'p5-q7',
        type: 'multiple',
        prompt: '8 × 9는 얼마일까요?',
        options: ['64', '72', '76', '81'],
        correctAnswer: '1',
      },
      {
        id: 'p5-q8',
        type: 'number',
        prompt: '9 × 6은 얼마일까요?',
        options: [],
        correctAnswer: '54',
      },
    ],
  },
  {
    id: 'preset-g2-integrated-seasons',
    title: '[2학년 통합] 사계절과 우리 동네 상식',
    subject: '2학년 통합',
    updatedAt: PRESET_UPDATED_AT,
    questions: [
      {
        id: 'p6-q1',
        type: 'multiple',
        prompt: '나뭇잎이 울긋불긋 단풍으로 물드는 계절은 언제일까요?',
        options: ['봄', '여름', '가을', '겨울'],
        correctAnswer: '2',
      },
      {
        id: 'p6-q2',
        type: 'ox',
        prompt: '불이 났을 때 신고하는 전화번호는 119예요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'p6-q3',
        type: 'multiple',
        prompt: '편지나 소포를 보내고 받는 우리 동네 기관은 어디일까요?',
        options: ['우체국', '소방서', '병원', '도서관'],
        correctAnswer: '0',
      },
      {
        id: 'p6-q4',
        type: 'ox',
        prompt: '횡단보도를 건널 때는 초록불이 켜지면 바로 뛰어 건너야 해요.',
        options: ['O', 'X'],
        correctAnswer: 'X',
      },
      {
        id: 'p6-q5',
        type: 'multiple',
        prompt: '겨울잠을 자는 동물로 알맞은 것은 어느 것일까요?',
        options: ['참새', '개구리', '강아지', '고양이'],
        correctAnswer: '1',
      },
      {
        id: 'p6-q6',
        type: 'multiple',
        prompt: '책을 무료로 빌려 읽을 수 있는 우리 동네 장소는?',
        options: ['경찰서', '은행', '도서관', '약국'],
        correctAnswer: '2',
      },
    ],
  },
  ...GRADE1_SEM2_MATH_SETS,
];
