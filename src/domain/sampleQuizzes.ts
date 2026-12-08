import { GRADE1_SEM2_MATH_SETS } from './grade1Sem2Math';
import type { QuizSet } from './types';

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

/** 빨간 사과 5개 일러스트 */
const FIVE_APPLES_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#FFFBEB"/>
  <g stroke="#92400E" stroke-width="3" stroke-linecap="round">
    <path d="M56 58 Q60 44 68 42" fill="none"/>
    <path d="M118 58 Q122 44 130 42" fill="none"/>
    <path d="M180 58 Q184 44 192 42" fill="none"/>
    <path d="M242 58 Q246 44 254 42" fill="none"/>
    <path d="M304 58 Q308 44 316 42" fill="none"/>
  </g>
  <g fill="#22C55E">
    <ellipse cx="66" cy="50" rx="9" ry="5" transform="rotate(-25 66 50)"/>
    <ellipse cx="128" cy="50" rx="9" ry="5" transform="rotate(-25 128 50)"/>
    <ellipse cx="190" cy="50" rx="9" ry="5" transform="rotate(-25 190 50)"/>
    <ellipse cx="252" cy="50" rx="9" ry="5" transform="rotate(-25 252 50)"/>
    <ellipse cx="314" cy="50" rx="9" ry="5" transform="rotate(-25 314 50)"/>
  </g>
  <g fill="#EF4444" stroke="#B91C1C" stroke-width="2.5">
    <circle cx="56" cy="96" r="26"/>
    <circle cx="118" cy="96" r="26"/>
    <circle cx="180" cy="96" r="26"/>
    <circle cx="242" cy="96" r="26"/>
    <circle cx="304" cy="96" r="26"/>
  </g>
  <g fill="#FCA5A5" opacity="0.75">
    <ellipse cx="47" cy="87" rx="5" ry="9" transform="rotate(-20 47 87)"/>
    <ellipse cx="109" cy="87" rx="5" ry="9" transform="rotate(-20 109 87)"/>
    <ellipse cx="171" cy="87" rx="5" ry="9" transform="rotate(-20 171 87)"/>
    <ellipse cx="233" cy="87" rx="5" ry="9" transform="rotate(-20 233 87)"/>
    <ellipse cx="295" cy="87" rx="5" ry="9" transform="rotate(-20 295 87)"/>
  </g>
</svg>
`);

/** 세모(삼각형) 도형 일러스트 */
const TRIANGLE_SHAPE_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#EFF6FF"/>
  <polygon points="180,26 266,150 94,150" fill="#3B82F6" stroke="#1D4ED8" stroke-width="6" stroke-linejoin="round"/>
  <circle cx="180" cy="26" r="6" fill="#FDE047"/>
  <circle cx="266" cy="150" r="6" fill="#FDE047"/>
  <circle cx="94" cy="150" r="6" fill="#FDE047"/>
</svg>
`);

/** 3시 30분 아날로그 시계 일러스트 */
const CLOCK_330_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#F0FDF4"/>
  <circle cx="180" cy="90" r="72" fill="#FFFFFF" stroke="#15803D" stroke-width="6"/>
  <g fill="#1E293B" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">
    <text x="180" y="37">12</text>
    <text x="236" y="95">3</text>
    <text x="180" y="153">6</text>
    <text x="124" y="95">9</text>
  </g>
  <line x1="180" y1="90" x2="214" y2="100" stroke="#EF4444" stroke-width="6" stroke-linecap="round"/>
  <line x1="180" y1="90" x2="180" y2="140" stroke="#2563EB" stroke-width="4" stroke-linecap="round"/>
  <circle cx="180" cy="90" r="6" fill="#0F172A"/>
</svg>
`);

/** 100원 동전 4개 일러스트 */
const COINS_400_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <rect width="360" height="180" rx="18" fill="#FEFCE8"/>
  <g stroke="#B45309" stroke-width="4" fill="#FDE047">
    <circle cx="66" cy="90" r="32"/>
    <circle cx="142" cy="90" r="32"/>
    <circle cx="218" cy="90" r="32"/>
    <circle cx="294" cy="90" r="32"/>
  </g>
  <g fill="#78350F" font-family="sans-serif" font-size="20" font-weight="bold" text-anchor="middle">
    <text x="66" y="97">100</text>
    <text x="142" y="97">100</text>
    <text x="218" y="97">100</text>
    <text x="294" y="97">100</text>
  </g>
</svg>
`);

const BASE_TIMESTAMP = 1740000000000;

/** 초등학교 1~2학년 수업에서 바로 사용할 수 있는 기본 퀴즈 세트 2종 */
export const DEFAULT_QUIZ_SETS: QuizSet[] = [
  {
    id: 'grade1-math-korean',
    title: '1학년 덧셈·뺄셈과 우리말 탐험',
    subject: '수학 · 국어',
    updatedAt: BASE_TIMESTAMP,
    questions: [
      {
        id: 'g1-q1',
        type: 'ox',
        prompt: '3 더하기 4는 7이에요. 맞으면 O, 틀리면 X를 눌러요!',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'g1-q2',
        type: 'image',
        prompt: '그림 속 빨간 사과는 모두 몇 개일까요?',
        imageDataUrl: FIVE_APPLES_SVG,
        options: ['3개', '4개', '5개', '6개'],
        correctAnswer: '2',
      },
      {
        id: 'g1-q3',
        type: 'multiple',
        prompt: '받침이 없는 낱말은 어느 것일까요?',
        options: ['사과', '수박', '연필', '책상'],
        correctAnswer: '0',
      },
      {
        id: 'g1-q4',
        type: 'number',
        prompt: '9 빼기 4는 얼마일까요? 숫자 패드로 눌러 보세요!',
        options: [],
        correctAnswer: '5',
      },
      {
        id: 'g1-q5',
        type: 'ox',
        prompt: '동그라미(원) 모양에는 뾰족한 꼭짓점이 있어요.',
        options: ['O', 'X'],
        correctAnswer: 'X',
      },
      {
        id: 'g1-q6',
        type: 'image',
        prompt: '그림에 보이는 파란색 도형은 어떤 모양일까요?',
        imageDataUrl: TRIANGLE_SHAPE_SVG,
        options: ['동그라미', '세모', '네모', '별'],
        correctAnswer: '1',
      },
      {
        id: 'g1-q7',
        type: 'multiple',
        prompt: '아침에 친구나 선생님을 만나면 하는 알맞은 인사는?',
        options: ['안녕히 주무세요', '잘 먹겠습니다', '안녕하세요', '다녀왔습니다'],
        correctAnswer: '2',
      },
      {
        id: 'g1-q8',
        type: 'number',
        prompt: '6 더하기 6은 얼마일까요? 숫자를 입력해 보세요!',
        options: [],
        correctAnswer: '12',
      },
    ],
  },
  {
    id: 'grade2-gugudan-clock',
    title: '2학년 구구단·시계·상식 퀴즈',
    subject: '수학 · 통합',
    updatedAt: BASE_TIMESTAMP,
    questions: [
      {
        id: 'g2-q1',
        type: 'multiple',
        prompt: '구구단 문제! 3 × 7은 얼마일까요?',
        options: ['18', '21', '24', '27'],
        correctAnswer: '1',
      },
      {
        id: 'g2-q2',
        type: 'image',
        prompt: '시계가 가리키는 시각은 몇 시 몇 분일까요?',
        imageDataUrl: CLOCK_330_SVG,
        options: ['3시 정각', '3시 30분', '6시 15분', '6시 30분'],
        correctAnswer: '1',
      },
      {
        id: 'g2-q3',
        type: 'ox',
        prompt: '1미터(m)는 100센티미터(cm)와 같아요.',
        options: ['O', 'X'],
        correctAnswer: 'O',
      },
      {
        id: 'g2-q4',
        type: 'number',
        prompt: '4 × 8은 얼마일까요? 숫자 패드로 입력해 보세요!',
        options: [],
        correctAnswer: '32',
      },
      {
        id: 'g2-q5',
        type: 'image',
        prompt: '그림 속 100원 동전을 모두 합하면 얼마일까요?',
        imageDataUrl: COINS_400_SVG,
        options: ['200원', '300원', '400원', '500원'],
        correctAnswer: '2',
      },
      {
        id: 'g2-q6',
        type: 'multiple',
        prompt: '우리나라에서 봄 다음에 찾아오는 계절은 무엇일까요?',
        options: ['여름', '가을', '겨울', '장마'],
        correctAnswer: '0',
      },
    ],
  },
  ...GRADE1_SEM2_MATH_SETS,
];
