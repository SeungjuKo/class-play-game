export type ClassicGameType = 'rocket' | 'board' | 'cake' | 'jump';
export type ArcadeGameType =
  | 'gold-quest'
  | 'fishing'
  | 'sky-jump'
  | 'zep-ox'
  | 'cafe'
  | 'tower-defense'
  | 'red-light';
export type GameType = ClassicGameType | ArcadeGameType;

export type QuestionType = 'ox' | 'multiple' | 'image' | 'number';

export type StudentId = 's1' | 's2' | 's3';

export type StudentHat =
  | 'none'
  | 'crown'
  | 'cat'
  | 'glasses'
  | 'wizard'
  | 'ribbon'
  | 'pirate'
  | 'astronaut-helmet'
  | 'dino';

export type ShopSlot = 'hat' | 'face' | 'top' | 'bottom' | 'rightHand' | 'leftHand';

export interface AvatarEquipment {
  hat: string;
  face?: string;
  top: string;
  bottom: string;
  rightHand: string;
  leftHand: string;
}

export interface ShopItem {
  id: string;
  slot: ShopSlot;
  name: string;
  description: string;
  price: number;
  rarity: 'basic' | 'cute' | 'hero' | 'legend';
  primaryColor: string;
  secondaryColor?: string;
}

export type AvatarFaceShape = 'round' | 'oval' | 'chubby';
export type AvatarHairStyle = 'short' | 'bob' | 'curly' | 'pigtails' | 'spiky' | 'bangs';
export type AvatarEyeStyle = 'round' | 'happy' | 'sparkle' | 'wide';
export type AvatarNoseStyle = 'button' | 'round' | 'tiny';
export type AvatarMouthStyle = 'smile' | 'grin' | 'cat' | 'open';

export interface ParametricAvatarTraits {
  skinColor: string;
  hairColor: string;
  hairStyle: AvatarHairStyle;
  faceShape: AvatarFaceShape;
  eyeStyle: AvatarEyeStyle;
  eyeScale: number;
  eyeSpacing: number;
  noseStyle: AvatarNoseStyle;
  mouthStyle: AvatarMouthStyle;
  cheekBlush: boolean;
  hasGlasses: boolean;
  glassesColor: string;
}

export type AvatarMode = 'procedural' | 'glb';

export interface StudentProfile {
  id: StudentId;
  name: string;
  photoDataUrl: string | null;
  shirtColor: string;
  hat?: StudentHat;
  pin?: string;
  /** 오늘의 상태 말풍선 (로비에서 편집, 로그인/로비 화면에 표시) */
  statusMessage?: string;
  /** 오늘의 기분 코드 (로비에서 선택, 로그인/로비 화면에 표시) */
  todayMood?: string;
  coins?: number;
  ownedItemIds?: string[];
  equipment?: AvatarEquipment;
  avatarTraits?: ParametricAvatarTraits;
  /** 3D 아바타 렌더링 모드: 'procedural'(기본 3D 블록/Mii) 또는 'glb'(커스텀 .glb 3D 모델) */
  avatarMode?: AvatarMode;
  /** .glb 3D 모델 URL (원격 HTTPS URL 또는 로컬 IndexedDB 키 'idb://...') */
  glbUrl?: string;
  /** 생성된 3D 아바타 미리보기 썸네일 URL */
  thumbnailUrl?: string;
}

export interface RoomOptions {
  arcadeDurationSec: number;
  zepRoundDurationSec: number;
  shuffleQuestions: boolean;
  untimedMode: boolean;
  autoReadTts: boolean;
}

export interface PlayHistoryEntry {
  id: string;
  playedAt: number;
  gameType: GameType;
  quizTitle: string;
  teamScore: number;
  studentScores: Record<StudentId, number>;
  studentNames: Record<StudentId, string>;
  mistakes: Array<{ prompt: string; wrongCount: number }>;
}

export interface QuestionItem {
  id: string;
  type: QuestionType;
  prompt: string;
  imageDataUrl?: string | null;
  options: string[];
  /**
   * - ox: 'O' | 'X'
   * - multiple / image: 정답 보기 인덱스 문자열 ('0' ~ '3')
   * - number: 정답 숫자 문자열 (예: '12')
   */
  correctAnswer: string;
}

export interface QuizSet {
  id: string;
  title: string;
  subject: string;
  questions: QuestionItem[];
  updatedAt: number;
}

export type RoomPhase = 'lobby' | 'question' | 'action' | 'reveal' | 'finished';

export interface StudentAnswer {
  value: string;
  isCorrect: boolean;
  answeredAt: number;
}

export interface RocketGameState {
  altitude: number;
  targetAltitude: number;
  boostCount: number;
  lastSuperBoost: boolean;
}

export interface BoardTile {
  index: number;
  label: string;
  kind: 'start' | 'normal' | 'bonus' | 'cheer' | 'treasure' | 'goal';
  delta?: number;
}

export interface BoardGameState {
  positions: Record<StudentId, number>;
  boardLength: number;
  pendingRollIds: StudentId[];
  lastRoll: { studentId: StudentId; dice: number; eventText: string | null } | null;
}

export interface CakeGameState {
  layers: number;
  targetLayers: number;
  pendingThrowIds: StudentId[];
  lastThrowerId: StudentId | null;
}

export interface JumpAction {
  studentId: StudentId;
  optionIndex: number;
  isCorrect: boolean;
  seq: number;
}

export interface JumpGameState {
  poppedOptionIndex: number | null;
  recentJumps: JumpAction[];
}

/* ==================== 김킷 · 블루킷 · ZEP 아케이드 상태 ==================== */

export interface ArcadeEventBanner {
  id: number;
  studentId: StudentId;
  text: string;
  highlight?: boolean;
}

export type GoldChestRewardKind =
  | 'gold-20'
  | 'gold-40'
  | 'gold-60'
  | 'double'
  | 'swap'
  | 'take-20'
  | 'gift-all';

export interface GoldChestOption {
  kind: GoldChestRewardKind;
  label: string;
}

export interface GoldQuestState {
  gold: Record<StudentId, number>;
  questionIndex: Record<StudentId, number>;
  /** 정답 맞힌 학생에게 열린 3개의 상자 선택지 (미오픈 시 null) */
  pendingChests: Partial<Record<StudentId, GoldChestOption[]>>;
  lastEvent: ArcadeEventBanner | null;
}

export type FishRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'boot';

export interface FishCatchRecord {
  id: number;
  studentId: StudentId;
  fishName: string;
  fishKind: 'goldfish' | 'trout' | 'octopus' | 'shark' | 'whale' | 'boot';
  weightKg: number;
  rarity: FishRarity;
}

export interface FishingGameState {
  totalWeight: Record<StudentId, number>;
  rodLevel: Record<StudentId, number>;
  catchCount: Record<StudentId, number>;
  questionIndex: Record<StudentId, number>;
  /** 정답을 맞혀 낚시할 수 있는 횟수 */
  pendingCasts: Record<StudentId, number>;
  lastCatch: FishCatchRecord | null;
}

export interface SkyPlatform {
  level: number;
  safeLane: 0 | 1 | 2;
  kind: 'normal' | 'spring' | 'cloud';
}

export interface SkyJumpGameState {
  height: Record<StudentId, number>;
  lane: Record<StudentId, 0 | 1 | 2>;
  energy: Record<StudentId, number>;
  questionIndex: Record<StudentId, number>;
  targetHeight: number;
  platforms: SkyPlatform[];
  lastAction: {
    id: number;
    studentId: StudentId;
    delta: number;
    kind: 'jump' | 'spring' | 'slip';
  } | null;
}

export interface ZepPlayerPos {
  /** 0 ~ 100 (%) */
  x: number;
  /** 0 ~ 100 (%) */
  y: number;
}

export interface ZepZoneOption {
  index: number;
  label: string;
  value: string;
}

export interface ZepOxGameState {
  positions: Record<StudentId, ZepPlayerPos>;
  zones: ZepZoneOption[];
  correctZoneIndex: number;
  roundSecondsLeft: number;
  roundDuration: number;
  eliminatedIds: StudentId[];
  roundSolved: boolean;
}

export type CafeFoodKind = 'bread' | 'juice' | 'icecream';

export interface CafeGameState {
  served: Record<StudentId, number>;
  stock: Record<StudentId, number>;
  questionIndex: Record<StudentId, number>;
  customerOrder: Record<StudentId, CafeFoodKind>;
  lastEvent: ArcadeEventBanner | null;
}

export interface TowerDefenseGameState {
  wave: number;
  castleHp: number;
  maxCastleHp: number;
  slimeHp: number;
  maxSlimeHp: number;
  towers: number;
  energy: Record<StudentId, number>;
  questionIndex: Record<StudentId, number>;
  lastAction: ArcadeEventBanner | null;
}

export interface RedLightGameState {
  progress: Record<StudentId, number>;
  light: 'green' | 'red';
  switchInSec: number;
  frozen: Record<StudentId, boolean>;
  questionIndex: Record<StudentId, number>;
  lastEvent: ArcadeEventBanner | null;
}

export interface ArcadeState {
  /** 아케이드 게임 전체 남은 시간 (초), zep-ox는 문항 기반 */
  timeLeftSec: number;
  durationSec: number;
  goldQuest: GoldQuestState;
  fishing: FishingGameState;
  skyJump: SkyJumpGameState;
  zepOx: ZepOxGameState;
  cafe: CafeGameState;
  towerDefense: TowerDefenseGameState;
  redLight: RedLightGameState;
}

export interface GameState {
  rocket: RocketGameState;
  board: BoardGameState;
  cake: CakeGameState;
  jump: JumpGameState;
  arcade: ArcadeState;
}

export type SoundEffectType =
  | 'correct'
  | 'wrong'
  | 'boost'
  | 'dice'
  | 'cake'
  | 'pop'
  | 'finish';

export interface RoomState {
  roomCode: string;
  gameType: GameType;
  phase: RoomPhase;
  paused?: boolean;
  /** 선생님 원클릭 '집중! 얼음!' 학생 태블릿 잠금 여부 */
  attentionFrozen?: boolean;
  options?: RoomOptions;
  students: StudentProfile[];
  connectedStudentIds: StudentId[];
  quizSetId: string;
  quizTitle: string;
  questions: QuestionItem[];
  currentQuestionIndex: number;
  answers: Partial<Record<StudentId, StudentAnswer>>;
  teamScore: number;
  studentScores: Record<StudentId, number>;
  studentCombos?: Record<StudentId, number>;
  feverActive?: boolean;
  mistakeStats?: Record<string, { wrong: number; right: number }>;
  gameState: GameState;
  soundEvent: { type: SoundEffectType; seq: number } | null;
}

export type ClientMessage =
  | { type: 'JOIN'; studentId: StudentId }
  | { type: 'SUBMIT_ANSWER'; studentId: StudentId; value: string }
  | { type: 'TRIGGER_ACTION'; studentId: StudentId; action: 'ROLL_DICE' | 'THROW_CAKE' }
  | { type: 'ARCADE_ANSWER'; studentId: StudentId; value: string }
  | { type: 'GOLD_PICK_CHEST'; studentId: StudentId; chestIndex: number }
  | { type: 'FISH_CATCH'; studentId: StudentId; timingBonus: boolean }
  | { type: 'SKY_JUMP'; studentId: StudentId; lane: 0 | 1 | 2 }
  | { type: 'ZEP_MOVE'; studentId: StudentId; x: number; y: number }
  | { type: 'CAFE_SERVE'; studentId: StudentId }
  | { type: 'TOWER_ACTION'; studentId: StudentId; action: 'build' | 'beam' }
  | { type: 'RED_LIGHT_STEP'; studentId: StudentId }
  | { type: 'SHOP_BUY'; studentId: StudentId; itemId: string }
  | { type: 'SHOP_EQUIP'; studentId: StudentId; itemId: string }
  | { type: 'REQUEST_STATE'; studentId?: StudentId };

export type HostMessage = {
  type: 'STATE_SYNC';
  state: RoomState;
};

export type TransportStatus = 'idle' | 'local-only' | 'connecting' | 'online' | 'error';
