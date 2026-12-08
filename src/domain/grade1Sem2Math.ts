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
  <circle cx="${cx}" cy="${cy}" r="72" fill="#FFFFFF" stroke="#0F766E" stroke-width="5"/>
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

/** 3단원: 네모(사각형) 3개 + 세모 2개 + 동그라미 1개 분류 그림 */
const SHAPE_CLASSIFY_SQUARES_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#EFF6FF"/>
  <rect x="28" y="32" width="48" height="48" fill="#3B82F6" stroke="#1D4ED8" stroke-width="3"/>
  <polygon points="130,30 158,80 102,80" fill="#F59E0B" stroke="#B45309" stroke-width="3"/>
  <rect x="188" y="32" width="52" height="48" fill="#10B981" stroke="#047857" stroke-width="3"/>
  <circle cx="300" cy="56" r="24" fill="#EC4899" stroke="#BE185D" stroke-width="3"/>
  <polygon points="90,104 118,154 62,154" fill="#F97316" stroke="#C2410C" stroke-width="3"/>
  <rect x="196" y="106" width="58" height="44" fill="#6366F1" stroke="#4338CA" stroke-width="3"/>
</svg>
`);

/** 3단원: 둥근 동그라미 도형 그림 */
const SHAPE_CIRCLE_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#FDF2F8"/>
  <circle cx="180" cy="90" r="58" fill="#F43F5E" stroke="#BE123C" stroke-width="6"/>
  <circle cx="160" cy="70" r="10" fill="#FDA4AF" opacity="0.7"/>
</svg>
`);

/** 5단원 규칙 1: 빨간 동그라미 - 파란 동그라미 반복 */
const PATTERN_RED_BLUE_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#FFFBEB"/>
  <circle cx="42" cy="90" r="22" fill="#EF4444" stroke="#B91C1C" stroke-width="3"/>
  <circle cx="98" cy="90" r="22" fill="#3B82F6" stroke="#1D4ED8" stroke-width="3"/>
  <circle cx="154" cy="90" r="22" fill="#EF4444" stroke="#B91C1C" stroke-width="3"/>
  <circle cx="210" cy="90" r="22" fill="#3B82F6" stroke="#1D4ED8" stroke-width="3"/>
  <circle cx="266" cy="90" r="22" fill="#EF4444" stroke="#B91C1C" stroke-width="3"/>
  <rect x="300" y="66" width="44" height="48" rx="10" fill="#FFFFFF" stroke="#94A3B8" stroke-width="3" stroke-dasharray="5 4"/>
  <text x="322" y="99" fill="#475569" font-family="sans-serif" font-size="26" font-weight="bold" text-anchor="middle">?</text>
</svg>
`);

/** 5단원 규칙 2: 세모 - 네모 - 동그라미 반복 */
const PATTERN_THREE_SHAPES_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#F0FDF4"/>
  <polygon points="42,66 64,112 20,112" fill="#F59E0B" stroke="#B45309" stroke-width="3"/>
  <rect x="78" y="68" width="40" height="40" fill="#3B82F6" stroke="#1D4ED8" stroke-width="3"/>
  <circle cx="154" cy="88" r="21" fill="#EC4899" stroke="#BE185D" stroke-width="3"/>
  <polygon points="210,66 232,112 188,112" fill="#F59E0B" stroke="#B45309" stroke-width="3"/>
  <rect x="246" y="68" width="40" height="40" fill="#3B82F6" stroke="#1D4ED8" stroke-width="3"/>
  <rect x="300" y="64" width="44" height="48" rx="10" fill="#FFFFFF" stroke="#94A3B8" stroke-width="3" stroke-dasharray="5 4"/>
  <text x="322" y="97" fill="#475569" font-family="sans-serif" font-size="26" font-weight="bold" text-anchor="middle">?</text>
</svg>
`);

/** 5단원 규칙 3: 큰 별 - 작은 별 반복 */
const PATTERN_BIG_SMALL_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#FEFCE8"/>
  <polygon points="48,54 57,76 80,78 62,93 67,116 48,103 29,116 34,93 16,78 39,76" fill="#FACC15" stroke="#CA8A04" stroke-width="2.5"/>
  <polygon points="112,72 117,84 130,85 120,94 123,106 112,99 101,106 104,94 94,85 107,84" fill="#FACC15" stroke="#CA8A04" stroke-width="2.5"/>
  <polygon points="178,54 187,76 210,78 192,93 197,116 178,103 159,116 164,93 146,78 169,76" fill="#FACC15" stroke="#CA8A04" stroke-width="2.5"/>
  <polygon points="242,72 247,84 260,85 250,94 253,106 242,99 231,106 234,94 224,85 237,84" fill="#FACC15" stroke="#CA8A04" stroke-width="2.5"/>
  <rect x="292" y="64" width="48" height="52" rx="10" fill="#FFFFFF" stroke="#94A3B8" stroke-width="3" stroke-dasharray="5 4"/>
  <text x="316" y="99" fill="#475569" font-family="sans-serif" font-size="26" font-weight="bold" text-anchor="middle">?</text>
</svg>
`);

/** 5단원 규칙 4: 빨강 - 노랑 - 초록 색 막대 반복 */
const PATTERN_THREE_COLORS_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#F8FAFC"/>
  <rect x="22" y="56" width="38" height="68" rx="8" fill="#EF4444"/>
  <rect x="76" y="56" width="38" height="68" rx="8" fill="#FACC15"/>
  <rect x="130" y="56" width="38" height="68" rx="8" fill="#22C55E"/>
  <rect x="184" y="56" width="38" height="68" rx="8" fill="#EF4444"/>
  <rect x="238" y="56" width="38" height="68" rx="8" fill="#FACC15"/>
  <rect x="294" y="56" width="44" height="68" rx="8" fill="#FFFFFF" stroke="#94A3B8" stroke-width="3" stroke-dasharray="5 4"/>
  <text x="316" y="99" fill="#475569" font-family="sans-serif" font-size="26" font-weight="bold" text-anchor="middle">?</text>
</svg>
`);

/** 종합 복습용 규칙: 네모 - 세모 반복 */
const PATTERN_SQUARE_TRIANGLE_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#EEF2FF"/>
  <rect x="22" y="68" width="40" height="40" fill="#6366F1" stroke="#4338CA" stroke-width="3"/>
  <polygon points="98,66 120,110 76,110" fill="#10B981" stroke="#047857" stroke-width="3"/>
  <rect x="134" y="68" width="40" height="40" fill="#6366F1" stroke="#4338CA" stroke-width="3"/>
  <polygon points="210,66 232,110 188,110" fill="#10B981" stroke="#047857" stroke-width="3"/>
  <rect x="246" y="68" width="40" height="40" fill="#6366F1" stroke="#4338CA" stroke-width="3"/>
  <rect x="300" y="64" width="44" height="48" rx="10" fill="#FFFFFF" stroke="#94A3B8" stroke-width="3" stroke-dasharray="5 4"/>
  <text x="322" y="97" fill="#475569" font-family="sans-serif" font-size="26" font-weight="bold" text-anchor="middle">?</text>
</svg>
`);

const UPDATED_AT = 1740000000000;
const SUBJECT = '1학년 2학기 수학';

/**
 * 2022 개정 초등학교 1학년 2학기 수학 6개 단원 + 전 단원 종합 복습 퀴즈 세트 (총 7세트 · 52문항)
 */
export const GRADE1_SEM2_MATH_SETS: QuizSet[] = [
  {
    id: 'g1s2-u1',
    title: '[1-2 수학 1단원] 100까지의 수',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-u1-q1',
        type: 'multiple',
        prompt: '10개씩 묶음 6개와 낱개 4개가 나타내는 수는 얼마일까요?',
        options: ['46', '60', '64', '74'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u1-q2',
        type: 'ox',
        prompt: '87은 78보다 더 큰 수예요. 맞으면 O, 틀리면 X!',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'g1s2-u1-q3',
        type: 'number',
        prompt: '79보다 1 큰 수는 얼마일까요? 숫자 패드로 눌러 보세요!',
        options: [],
        correctAnswer: '80',
      },
      {
        id: 'g1s2-u1-q4',
        type: 'multiple',
        prompt: '50, 60, ( ), 80, 90에서 빈칸에 들어갈 알맞은 수는?',
        options: ['65', '70', '75', '85'],
        correctAnswer: '1',
      },
      {
        id: 'g1s2-u1-q5',
        type: 'ox',
        prompt: '14는 둘씩 짝을 지을 수 있는 짝수예요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'g1s2-u1-q6',
        type: 'multiple',
        prompt: '보기 중 홀수는 어느 것일까요?',
        options: ['12', '14', '17', '20'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u1-q7',
        type: 'number',
        prompt: '90보다 10 큰 수는 얼마일까요?',
        options: [],
        correctAnswer: '100',
      },
    ],
  },
  {
    id: 'g1s2-u2',
    title: '[1-2 수학 2단원] 덧셈과 뺄셈 (1)',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-u2-q1',
        type: 'number',
        prompt: '23 + 5는 얼마일까요?',
        options: [],
        correctAnswer: '28',
      },
      {
        id: 'g1s2-u2-q2',
        type: 'multiple',
        prompt: '42 + 7은 얼마일까요?',
        options: ['47', '48', '49', '50'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u2-q3',
        type: 'number',
        prompt: '31 + 24는 얼마일까요? 숫자 패드로 입력해 보세요!',
        options: [],
        correctAnswer: '55',
      },
      {
        id: 'g1s2-u2-q4',
        type: 'multiple',
        prompt: '52 + 36의 값은 얼마일까요?',
        options: ['78', '86', '88', '98'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u2-q5',
        type: 'number',
        prompt: '48 - 5는 얼마일까요?',
        options: [],
        correctAnswer: '43',
      },
      {
        id: 'g1s2-u2-q6',
        type: 'multiple',
        prompt: '69 - 24는 얼마일까요?',
        options: ['35', '43', '45', '47'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u2-q7',
        type: 'number',
        prompt: '75 - 32는 얼마일까요?',
        options: [],
        correctAnswer: '43',
      },
      {
        id: 'g1s2-u2-q8',
        type: 'multiple',
        prompt: '사과가 34개 있었는데 12개를 먹었어요. 남은 사과는 몇 개일까요?',
        options: ['20개', '22개', '24개', '46개'],
        correctAnswer: '1',
      },
    ],
  },
  {
    id: 'g1s2-u3',
    title: '[1-2 수학 3단원] 모양과 시각',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-u3-q1',
        type: 'image',
        prompt: '그림 속 네모 모양은 모두 몇 개일까요?',
        imageDataUrl: SHAPE_CLASSIFY_SQUARES_SVG,
        options: ['1개', '2개', '3개', '4개'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u3-q2',
        type: 'image',
        prompt: '곧은 선이 없고 둥근 이 모양의 이름은 무엇일까요?',
        imageDataUrl: SHAPE_CIRCLE_SVG,
        options: ['세모', '네모', '동그라미', '별'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u3-q3',
        type: 'image',
        prompt: '시계가 가리키는 시각은 몇 시일까요?',
        imageDataUrl: makeClockSvg(3, 0, '#F0FDF4'),
        options: ['2시', '3시', '4시', '12시'],
        correctAnswer: '1',
      },
      {
        id: 'g1s2-u3-q4',
        type: 'image',
        prompt: '짧은바늘이 9, 긴바늘이 12를 가리켜요. 몇 시일까요?',
        imageDataUrl: makeClockSvg(9, 0, '#EFF6FF'),
        options: ['6시', '8시', '9시', '12시'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u3-q5',
        type: 'image',
        prompt: '긴바늘이 6에 있어요! 시계가 가리키는 시각은?',
        imageDataUrl: makeClockSvg(4, 30, '#FEFCE8'),
        options: ['4시', '4시 30분', '5시 30분', '6시 20분'],
        correctAnswer: '1',
      },
      {
        id: 'g1s2-u3-q6',
        type: 'image',
        prompt: '그림 속 시계는 몇 시 몇 분일까요?',
        imageDataUrl: makeClockSvg(7, 30, '#FDF2F8'),
        options: ['6시 30분', '7시', '7시 30분', '8시 30분'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u3-q7',
        type: 'ox',
        prompt: '세모 모양은 뾰족한 곳이 3군데 있어요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
    ],
  },
  {
    id: 'g1s2-u4',
    title: '[1-2 수학 4단원] 덧셈과 뺄셈 (2)',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-u4-q1',
        type: 'number',
        prompt: '세 수의 덧셈! 2 + 3 + 4는 얼마일까요?',
        options: [],
        correctAnswer: '9',
      },
      {
        id: 'g1s2-u4-q2',
        type: 'multiple',
        prompt: '세 수의 뺄셈! 9 - 3 - 2는 얼마일까요?',
        options: ['2', '3', '4', '5'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u4-q3',
        type: 'number',
        prompt: '10이 되는 더하기! 7에 얼마를 더하면 10이 될까요?',
        options: [],
        correctAnswer: '3',
      },
      {
        id: 'g1s2-u4-q4',
        type: 'multiple',
        prompt: '10에서 4를 빼면 얼마일까요?',
        options: ['4', '5', '6', '7'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u4-q5',
        type: 'number',
        prompt: '10을 만들어 더해요! 6 + 4 + 5는 얼마일까요?',
        options: [],
        correctAnswer: '15',
      },
      {
        id: 'g1s2-u4-q6',
        type: 'multiple',
        prompt: '10을 만들어 더해요! 8 + 2 + 7은 얼마일까요?',
        options: ['15', '16', '17', '18'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u4-q7',
        type: 'number',
        prompt: '3 + 7 + 6은 얼마일까요? 숫자를 입력해 보세요!',
        options: [],
        correctAnswer: '16',
      },
    ],
  },
  {
    id: 'g1s2-u5',
    title: '[1-2 수학 5단원] 규칙 찾기',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-u5-q1',
        type: 'image',
        prompt: '색깔 규칙을 찾아요! 물음표(?) 자리에 들어갈 동그라미는?',
        imageDataUrl: PATTERN_RED_BLUE_SVG,
        options: ['빨간 동그라미', '파란 동그라미', '노란 동그라미', '초록 세모'],
        correctAnswer: '1',
      },
      {
        id: 'g1s2-u5-q2',
        type: 'image',
        prompt: '모양 규칙을 찾아요! 물음표(?) 자리에 들어갈 모양은?',
        imageDataUrl: PATTERN_THREE_SHAPES_SVG,
        options: ['세모', '네모', '동그라미', '별'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u5-q3',
        type: 'image',
        prompt: '크기 규칙을 찾아요! 물음표(?) 자리에 들어갈 모양은?',
        imageDataUrl: PATTERN_BIG_SMALL_SVG,
        options: ['큰 별', '작은 별', '네모', '세모'],
        correctAnswer: '0',
      },
      {
        id: 'g1s2-u5-q4',
        type: 'image',
        prompt: '세 가지 색이 반복돼요! 물음표(?) 자리에 들어갈 색은?',
        imageDataUrl: PATTERN_THREE_COLORS_SVG,
        options: ['빨강', '노랑', '초록', '파랑'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u5-q5',
        type: 'number',
        prompt: '수 배열 규칙! 2, 4, 6, 8, ( )에서 빈칸에 들어갈 수는?',
        options: [],
        correctAnswer: '10',
      },
      {
        id: 'g1s2-u5-q6',
        type: 'multiple',
        prompt: '수 배열 규칙! 1, 3, 5, 7, ( )에서 빈칸에 알맞은 수는?',
        options: ['8', '9', '10', '11'],
        correctAnswer: '1',
      },
      {
        id: 'g1s2-u5-q7',
        type: 'number',
        prompt: '10씩 커지는 규칙! 10, 20, 30, ( ), 50에서 빈칸의 수는?',
        options: [],
        correctAnswer: '40',
      },
    ],
  },
  {
    id: 'g1s2-u6',
    title: '[1-2 수학 6단원] 덧셈과 뺄셈 (3)',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-u6-q1',
        type: 'number',
        prompt: '받아올림 덧셈! 8 + 5는 얼마일까요?',
        options: [],
        correctAnswer: '13',
      },
      {
        id: 'g1s2-u6-q2',
        type: 'multiple',
        prompt: '9 + 6은 얼마일까요?',
        options: ['13', '14', '15', '16'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u6-q3',
        type: 'number',
        prompt: '7 + 8은 얼마일까요? 숫자 패드로 눌러 보세요!',
        options: [],
        correctAnswer: '15',
      },
      {
        id: 'g1s2-u6-q4',
        type: 'multiple',
        prompt: '6 + 7의 값은 얼마일까요?',
        options: ['11', '12', '13', '14'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u6-q5',
        type: 'number',
        prompt: '받아내림 뺄셈! 13 - 5는 얼마일까요?',
        options: [],
        correctAnswer: '8',
      },
      {
        id: 'g1s2-u6-q6',
        type: 'multiple',
        prompt: '15 - 7은 얼마일까요?',
        options: ['6', '7', '8', '9'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-u6-q7',
        type: 'number',
        prompt: '14 - 6은 얼마일까요?',
        options: [],
        correctAnswer: '8',
      },
      {
        id: 'g1s2-u6-q8',
        type: 'multiple',
        prompt: '12 - 9는 얼마일까요?',
        options: ['2', '3', '4', '5'],
        correctAnswer: '1',
      },
    ],
  },
  {
    id: 'g1s2-all',
    title: '[1-2 수학 종합] 전 단원 총정리',
    subject: SUBJECT,
    updatedAt: UPDATED_AT,
    questions: [
      {
        id: 'g1s2-all-q1',
        type: 'multiple',
        prompt: '[1단원] 10개씩 묶음 8개와 낱개 3개가 나타내는 수는?',
        options: ['38', '80', '83', '93'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-all-q2',
        type: 'number',
        prompt: '[2단원] 45 + 23은 얼마일까요?',
        options: [],
        correctAnswer: '68',
      },
      {
        id: 'g1s2-all-q3',
        type: 'image',
        prompt: '[3단원] 시계가 가리키는 시각은 몇 시 몇 분일까요?',
        imageDataUrl: makeClockSvg(11, 30, '#EFF6FF'),
        options: ['10시 30분', '11시', '11시 30분', '12시 30분'],
        correctAnswer: '2',
      },
      {
        id: 'g1s2-all-q4',
        type: 'ox',
        prompt: '[3단원] 네모 모양에는 곧은 선이 4개 있어요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'g1s2-all-q5',
        type: 'number',
        prompt: '[4단원] 10을 만들어 더해요! 7 + 3 + 6은 얼마일까요?',
        options: [],
        correctAnswer: '16',
      },
      {
        id: 'g1s2-all-q6',
        type: 'image',
        prompt: '[5단원] 규칙에 따라 물음표(?) 자리에 들어갈 모양은?',
        imageDataUrl: PATTERN_SQUARE_TRIANGLE_SVG,
        options: ['네모', '세모', '동그라미', '별'],
        correctAnswer: '1',
      },
      {
        id: 'g1s2-all-q7',
        type: 'number',
        prompt: '[6단원] 받아올림 덧셈! 9 + 8은 얼마일까요?',
        options: [],
        correctAnswer: '17',
      },
      {
        id: 'g1s2-all-q8',
        type: 'multiple',
        prompt: '[6단원] 받아내림 뺄셈! 16 - 9는 얼마일까요?',
        options: ['5', '6', '7', '8'],
        correctAnswer: '2',
      },
    ],
  },
];
