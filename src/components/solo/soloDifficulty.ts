import type { StudentProfile } from '../../domain/types';

export type SoloDifficulty = 'easy' | 'normal' | 'hard';

export function getDifficultyTuning(difficulty: SoloDifficulty = 'normal') {
  if (difficulty === 'easy') {
    return { speedMult: 0.9, spawnMult: 1.15, scoreMult: 1.0, coinMult: 1.0, label: '쉬움' };
  }
  if (difficulty === 'hard') {
    return { speedMult: 1.62, spawnMult: 0.56, scoreMult: 1.7, coinMult: 1.7, label: '어려움' };
  }
  return { speedMult: 1.25, spawnMult: 0.78, scoreMult: 1.3, coinMult: 1.3, label: '중간' };
}

export interface SoloGameProps {
  student: StudentProfile;
  muted: boolean;
  difficulty?: SoloDifficulty;
  onFinish: (result: { score: number; summary: string }) => void;
}
