import type { SoundEffectType } from './types';

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    return null;
  }

  if (!sharedAudioContext) {
    try {
      sharedAudioContext = new AudioCtx();
    } catch {
      return null;
    }
  }

  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {
      // 사용자 제스처 이전 자동 재생 제한은 조용히 무시
    });
  }

  return sharedAudioContext;
}

interface ToneStep {
  freq: number;
  startOffset: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  slideToFreq?: number;
}

function playSequence(ctx: AudioContext, steps: ToneStep[]): void {
  const now = ctx.currentTime;

  for (const step of steps) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const start = now + step.startOffset;
    const end = start + step.duration;
    const peakGain = step.gain ?? 0.14;

    osc.type = step.type ?? 'sine';
    osc.frequency.setValueAtTime(step.freq, start);
    if (step.slideToFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, step.slideToFreq), end);
    }

    gainNode.gain.setValueAtTime(0.0001, start);
    gainNode.gain.exponentialRampToValueAtTime(peakGain, start + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(start);
    osc.stop(end + 0.02);
  }
}

/**
 * Web Audio API로 교실용 경쾌한 효과음을 합성한다.
 * 음소거 상태이거나 AudioContext 미지원 환경에서는 안전하게 무시한다.
 */
export function playSoundEffect(type: SoundEffectType, muted: boolean): void {
  if (muted) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    switch (type) {
      case 'correct':
        // 밝은 도-미-솔 딩동댕
        playSequence(ctx, [
          { freq: 523.25, startOffset: 0, duration: 0.11, type: 'triangle', gain: 0.14 },
          { freq: 659.25, startOffset: 0.09, duration: 0.11, type: 'triangle', gain: 0.14 },
          { freq: 783.99, startOffset: 0.18, duration: 0.2, type: 'sine', gain: 0.16 },
        ]);
        break;

      case 'wrong':
        // 부드럽고 낮게 내려가는 띠옹
        playSequence(ctx, [
          { freq: 310, startOffset: 0, duration: 0.14, type: 'triangle', gain: 0.12 },
          { freq: 245, startOffset: 0.13, duration: 0.2, type: 'triangle', gain: 0.12 },
        ]);
        break;

      case 'boost':
        // 로켓 슈퍼 부스터 상승 화음
        playSequence(ctx, [
          {
            freq: 330,
            slideToFreq: 980,
            startOffset: 0,
            duration: 0.28,
            type: 'triangle',
            gain: 0.14,
          },
          { freq: 523.25, startOffset: 0.22, duration: 0.12, type: 'sine', gain: 0.14 },
          { freq: 659.25, startOffset: 0.3, duration: 0.12, type: 'sine', gain: 0.14 },
          { freq: 1046.5, startOffset: 0.38, duration: 0.28, type: 'sine', gain: 0.16 },
        ]);
        break;

      case 'dice':
        // 통통 튀는 주사위 굴림음
        playSequence(ctx, [
          { freq: 420, startOffset: 0, duration: 0.055, type: 'triangle', gain: 0.11 },
          { freq: 560, startOffset: 0.065, duration: 0.055, type: 'triangle', gain: 0.11 },
          { freq: 480, startOffset: 0.13, duration: 0.055, type: 'triangle', gain: 0.11 },
          { freq: 680, startOffset: 0.2, duration: 0.12, type: 'sine', gain: 0.14 },
        ]);
        break;

      case 'cake':
        // 말랑하게 착! 쌓이는 케이크 효과음
        playSequence(ctx, [
          {
            freq: 280,
            slideToFreq: 520,
            startOffset: 0,
            duration: 0.11,
            type: 'sine',
            gain: 0.14,
          },
          { freq: 660, startOffset: 0.11, duration: 0.16, type: 'triangle', gain: 0.14 },
        ]);
        break;

      case 'pop':
        // 풍선 팡! 터지는 경쾌한 팝
        playSequence(ctx, [
          {
            freq: 260,
            slideToFreq: 920,
            startOffset: 0,
            duration: 0.09,
            type: 'sine',
            gain: 0.16,
          },
          { freq: 880, startOffset: 0.09, duration: 0.14, type: 'triangle', gain: 0.14 },
        ]);
        break;

      case 'finish':
        // 게임 종료 축하 팡파르
        playSequence(ctx, [
          { freq: 523.25, startOffset: 0, duration: 0.12, type: 'triangle', gain: 0.14 },
          { freq: 659.25, startOffset: 0.12, duration: 0.12, type: 'triangle', gain: 0.14 },
          { freq: 783.99, startOffset: 0.24, duration: 0.12, type: 'triangle', gain: 0.14 },
          { freq: 1046.5, startOffset: 0.36, duration: 0.38, type: 'sine', gain: 0.18 },
        ]);
        break;
    }
  } catch {
    // 오디오 재생 오류는 게임 진행을 막지 않도록 무시
  }
}
