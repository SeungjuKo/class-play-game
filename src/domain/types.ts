export type GameType = 'rocket' | 'board' | 'cake' | 'jump';

export type QuestionType = 'ox' | 'multiple' | 'image' | 'number';

export type StudentId = 's1' | 's2' | 's3';

export interface StudentProfile {
  id: StudentId;
  name: string;
  photoDataUrl: string | null;
  shirtColor: string;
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

export interface GameState {
  rocket: RocketGameState;
  board: BoardGameState;
  cake: CakeGameState;
  jump: JumpGameState;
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
  students: StudentProfile[];
  connectedStudentIds: StudentId[];
  quizSetId: string;
  quizTitle: string;
  questions: QuestionItem[];
  currentQuestionIndex: number;
  answers: Partial<Record<StudentId, StudentAnswer>>;
  teamScore: number;
  studentScores: Record<StudentId, number>;
  gameState: GameState;
  soundEvent: { type: SoundEffectType; seq: number } | null;
}

export type ClientMessage =
  | { type: 'JOIN'; studentId: StudentId }
  | { type: 'SUBMIT_ANSWER'; studentId: StudentId; value: string }
  | { type: 'TRIGGER_ACTION'; studentId: StudentId; action: 'ROLL_DICE' | 'THROW_CAKE' }
  | { type: 'REQUEST_STATE'; studentId?: StudentId };

export type HostMessage = {
  type: 'STATE_SYNC';
  state: RoomState;
};

export type TransportStatus = 'idle' | 'local-only' | 'connecting' | 'online' | 'error';
