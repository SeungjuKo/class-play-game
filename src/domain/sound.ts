import type { GameType, SoundEffectType } from './types';

let sharedAudioContext: AudioContext | null = null;
let sharedMasterNode: AudioNode | null = null;
let bgmVolume = 0.7;
let sfxVolume = 0.85;
let bgmTempoMultiplier = 1.0;
let lastSfxTimestamp = 0;

/**
 * 모든 효과음/BGM이 거치는 마스터 리미터(Gain -> DynamicsCompressor -> Destination).
 * 여러 버튼/음표가 겹쳐도 디지털 클리핑(찌직·찢어지는 큰 소음)을 원천 차단한다.
 */
function getMasterOutput(ctx: AudioContext): AudioNode {
  if (sharedMasterNode && sharedAudioContext === ctx) {
    return sharedMasterNode;
  }

  try {
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.72;

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(14, ctx.currentTime);
      compressor.ratio.setValueAtTime(12, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    sharedMasterNode = masterGain;
    return masterGain;
  } catch {
    return ctx.destination;
  }
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function setBgmVolume(volume: number): void {
  bgmVolume = clampUnit(volume);
}

export function getBgmVolume(): number {
  return bgmVolume;
}

export function setSfxVolume(volume: number): void {
  sfxVolume = clampUnit(volume);
}

export function getSfxVolume(): number {
  return sfxVolume;
}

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
      sharedMasterNode = null;
    } catch {
      return null;
    }
  }

  return sharedAudioContext;
}

/**
 * AudioContext가 'running' 상태일 때만 안전하게 재생한다.
 * suspended 상태에서 오실레이터를 미리 예약하면 재개 시 한꺼번에 폭발하는 큰 소음이 발생하므로,
 * 반드시 resume() 완료 후(150ms 이내)에만 스케줄링한다.
 */
function runWhenAudioReady(ctx: AudioContext, fn: (runningCtx: AudioContext) => void): void {
  if (ctx.state === 'running') {
    fn(ctx);
    return;
  }

  if (ctx.state === 'suspended') {
    const requestedAt = performance.now();
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running' && performance.now() - requestedAt < 180) {
          fn(ctx);
        }
      })
      .catch(() => {
        // 사용자 제스처 이전 자동 재생 제한은 조용히 무시
      });
  }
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
  if (sfxVolume <= 0) {
    return;
  }

  const nowMs = performance.now();
  if (nowMs - lastSfxTimestamp < 32) {
    return;
  }
  lastSfxTimestamp = nowMs;

  runWhenAudioReady(ctx, (runningCtx) => {
    const masterOut = getMasterOutput(runningCtx);
    const now = runningCtx.currentTime + 0.006;

    for (const step of steps) {
      const osc = runningCtx.createOscillator();
      const gainNode = runningCtx.createGain();
      const start = now + step.startOffset;
      const safeDuration = Math.max(0.03, step.duration);
      const end = start + safeDuration;
      const attackEnd = start + Math.min(0.015, safeDuration * 0.35);
      const peakGain = Math.min(0.22, Math.max(0.0002, (step.gain ?? 0.14) * sfxVolume));

      osc.type = step.type ?? 'sine';
      osc.frequency.setValueAtTime(step.freq, start);
      if (step.slideToFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, step.slideToFreq), end);
      }

      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(peakGain, attackEnd);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gainNode);
      gainNode.connect(masterOut);

      osc.start(start);
      osc.stop(end + 0.025);
    }
  });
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

/**
 * 천막이 열리며 게임 무대가 나타날 때 재생하는 상승 아르페지오("띠리리링~ 짜잔!") 효과음
 */
export function playCurtainSound(muted: boolean): void {
  if (muted) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    playSequence(ctx, [
      // 경쾌한 상승 아르페지오 (띠-리-리-링~)
      { freq: 392.0, startOffset: 0.0, duration: 0.09, type: 'triangle', gain: 0.11 },
      { freq: 523.25, startOffset: 0.06, duration: 0.09, type: 'triangle', gain: 0.12 },
      { freq: 659.25, startOffset: 0.12, duration: 0.09, type: 'triangle', gain: 0.12 },
      { freq: 783.99, startOffset: 0.18, duration: 0.11, type: 'triangle', gain: 0.13 },
      { freq: 1046.5, startOffset: 0.24, duration: 0.16, type: 'sine', gain: 0.14 },
      // 무대 등장 화음 (짜잔!)
      { freq: 523.25, startOffset: 0.4, duration: 0.38, type: 'triangle', gain: 0.11 },
      { freq: 659.25, startOffset: 0.4, duration: 0.38, type: 'sine', gain: 0.11 },
      { freq: 783.99, startOffset: 0.4, duration: 0.38, type: 'sine', gain: 0.11 },
      { freq: 1046.5, startOffset: 0.42, duration: 0.42, type: 'sine', gain: 0.13 },
    ]);
  } catch {
    // 오디오 재생 오류는 게임 진행을 막지 않도록 무시
  }
}

// ---------------------------------------------------------------------------
// 절차적 효과음 (Procedural SFX: 점프 · 수집 콤보 · 충돌 · 게임오버)
// ---------------------------------------------------------------------------

function randomPitchFactor(spread: number): number {
  return 1 + (Math.random() * 2 - 1) * spread;
}

function playNoiseBurst(
  ctx: AudioContext,
  options: {
    duration: number;
    filterType: BiquadFilterType;
    filterFreq: number;
    gain: number;
  },
): void {
  if (sfxVolume <= 0) {
    return;
  }

  runWhenAudioReady(ctx, (runningCtx) => {
    const masterOut = getMasterOutput(runningCtx);
    const now = runningCtx.currentTime + 0.006;
    const safeDuration = Math.max(0.02, options.duration);
    const sampleCount = Math.max(1, Math.floor(runningCtx.sampleRate * safeDuration));
    const buffer = runningCtx.createBuffer(1, sampleCount, runningCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = runningCtx.createBufferSource();
    source.buffer = buffer;

    const filter = runningCtx.createBiquadFilter();
    filter.type = options.filterType;
    filter.frequency.setValueAtTime(options.filterFreq, now);

    const gainNode = runningCtx.createGain();
    const peak = Math.min(0.18, Math.max(0.0002, options.gain * sfxVolume));
    const attackEnd = now + Math.min(0.005, safeDuration * 0.25);
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(peak, attackEnd);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + safeDuration);

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(masterOut);

    source.start(now);
    source.stop(now + safeDuration + 0.015);
  });
}

const COLLECT_COMBO_SCALE = [
  523.25, // C5 (1콤보)
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0, // A6
  1975.53, // B6
  2093.0, // C7 (12콤보+)
] as const;

/**
 * 절차적 점프 SFX: 260Hz -> 640Hz 상승 톤(0.14초) + 0.95~1.05 미세 피치 랜덤화
 */
export function playJumpSfx(muted: boolean): void {
  if (muted || sfxVolume <= 0) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    const pitch = randomPitchFactor(0.05);
    playSequence(ctx, [
      {
        freq: 260 * pitch,
        slideToFreq: 640 * pitch,
        startOffset: 0,
        duration: 0.14,
        type: 'triangle',
        gain: 0.14,
      },
      {
        freq: 390 * pitch,
        slideToFreq: 780 * pitch,
        startOffset: 0.01,
        duration: 0.11,
        type: 'sine',
        gain: 0.08,
      },
    ]);
  } catch {
    // 오디오 재생 오류는 무시
  }
}

/**
 * 절차적 수집 SFX: 짧은 하이패스 화이트 노이즈(0.03초) + 콤보에 따라 상승하는 2화음(±3% 랜덤 피치)
 */
export function playCollectSfx(combo: number, muted: boolean): void {
  if (muted || sfxVolume <= 0) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    const safeCombo = Number.isFinite(combo) ? Math.max(1, Math.floor(combo)) : 1;
    const scaleIndex = Math.min(COLLECT_COMBO_SCALE.length - 1, safeCombo - 1);
    const pitch = randomPitchFactor(0.03);
    const rootFreq = COLLECT_COMBO_SCALE[scaleIndex] * pitch;
    const harmonyFreq = rootFreq * 1.25; // 밝은 장3도 화음

    playNoiseBurst(ctx, {
      duration: 0.03,
      filterType: 'highpass',
      filterFreq: 2800,
      gain: 0.09,
    });

    playSequence(ctx, [
      { freq: rootFreq, startOffset: 0, duration: 0.12, type: 'triangle', gain: 0.13 },
      { freq: harmonyFreq, startOffset: 0.04, duration: 0.16, type: 'sine', gain: 0.12 },
    ]);
  } catch {
    // 오디오 재생 오류는 무시
  }
}

/**
 * 절차적 충돌/피격 SFX: 로우패스 화이트 노이즈(0.12초) + 저음 하강 톤(160Hz -> 55Hz) + 미세 랜덤 피치
 */
export function playHitSfx(muted: boolean): void {
  if (muted || sfxVolume <= 0) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    const pitch = randomPitchFactor(0.05);
    playNoiseBurst(ctx, {
      duration: 0.12,
      filterType: 'lowpass',
      filterFreq: 520,
      gain: 0.16,
    });

    playSequence(ctx, [
      {
        freq: 160 * pitch,
        slideToFreq: 55 * pitch,
        startOffset: 0,
        duration: 0.16,
        type: 'triangle',
        gain: 0.18,
      },
    ]);
  } catch {
    // 오디오 재생 오류는 무시
  }
}

/**
 * 절차적 게임 종료/실패 SFX: 부드러운 하강 톤 4음 (440 -> 370 -> 311 -> 220Hz, 총 0.48초)
 */
export function playGameOverSfx(muted: boolean): void {
  if (muted || sfxVolume <= 0) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    playSequence(ctx, [
      { freq: 440, startOffset: 0.0, duration: 0.12, type: 'triangle', gain: 0.13 },
      { freq: 370, startOffset: 0.11, duration: 0.12, type: 'triangle', gain: 0.13 },
      { freq: 311, startOffset: 0.22, duration: 0.12, type: 'triangle', gain: 0.13 },
      { freq: 220, startOffset: 0.33, duration: 0.15, type: 'sine', gain: 0.15 },
    ]);
  } catch {
    // 오디오 재생 오류는 무시
  }
}

// ---------------------------------------------------------------------------
// 통통 튀는 교실용 배경음악(BGM) 합성 엔진
// ---------------------------------------------------------------------------

/** 음계 주파수표 (Hz) */
const NOTE = {
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
} as const;

export type BgmMode = GameType | 'lobby';

interface BgmPattern {
  /** 템포 (BPM, 4분음표 기준) */
  bpm: number;
  /** 음색 스타일 (기본 bounce: 마림바+스타카토, calm: 포근한 오르골·칼림바) */
  style?: 'bounce' | 'calm';
  /** 멜로디 (8분음표 16스텝 = 8박 루프, null은 쉼표) */
  melody: Array<number | null>;
  /** 베이스 (8분음표 16스텝, null은 쉼표) */
  bass: Array<number | null>;
}

/** 대기화면(lobby) 및 게임 8종별 16스텝 루프 멜로디 */
const BGM_PATTERNS: Record<BgmMode, BgmPattern> = {
  // 홈 대기화면: 포근하고 평화로운 오르골·칼림바 (88 BPM, F장조 부드러운 아르페지오)
  lobby: {
    bpm: 88,
    style: 'calm',
    melody: [
      NOTE.F4, NOTE.A4, NOTE.C5, null,
      NOTE.G4, NOTE.Bb4, NOTE.D5, null,
      NOTE.A4, NOTE.C5, NOTE.F5, NOTE.E5,
      NOTE.D5, NOTE.C5, NOTE.A4, null,
    ],
    bass: [
      NOTE.F3, null, null, null,
      NOTE.G3, null, null, null,
      NOTE.C3, null, null, null,
      NOTE.F3, null, null, null,
    ],
  },
  // 경쾌한 우주 탐험 (132 BPM, C장조)
  rocket: {
    bpm: 132,
    melody: [
      NOTE.C5, null, NOTE.E5, NOTE.G5,
      NOTE.A5, null, NOTE.G5, null,
      NOTE.F5, NOTE.E5, NOTE.D5, NOTE.C5,
      NOTE.D5, null, NOTE.G5, null,
    ],
    bass: [
      NOTE.C3, null, NOTE.G3, null,
      NOTE.F3, null, NOTE.C4, null,
      NOTE.D3, null, NOTE.G3, null,
      NOTE.G3, null, NOTE.C3, null,
    ],
  },
  // 통통 튀는 보물섬 행진 (126 BPM, F장조)
  board: {
    bpm: 126,
    melody: [
      NOTE.F4, NOTE.A4, NOTE.C5, null,
      NOTE.D5, NOTE.C5, NOTE.A4, null,
      NOTE.Bb4, NOTE.A4, NOTE.G4, NOTE.A4,
      NOTE.C5, null, NOTE.F5, null,
    ],
    bass: [
      NOTE.F3, null, NOTE.C3, null,
      NOTE.F3, null, NOTE.C4, null,
      NOTE.G3, null, NOTE.C3, null,
      NOTE.C3, null, NOTE.F3, null,
    ],
  },
  // 귀여운 요리사 바운스 (124 BPM, G장조)
  cake: {
    bpm: 124,
    melody: [
      NOTE.G4, null, NOTE.B4, NOTE.D5,
      NOTE.E5, null, NOTE.D5, NOTE.B4,
      NOTE.C5, NOTE.B4, NOTE.A4, NOTE.B4,
      NOTE.D5, null, NOTE.G5, null,
    ],
    bass: [
      NOTE.G3, null, NOTE.D3, null,
      NOTE.C3, null, NOTE.G3, null,
      NOTE.A3, null, NOTE.D3, null,
      NOTE.D3, null, NOTE.G3, null,
    ],
  },
  // 신나는 점프 리듬 (138 BPM, 밝은 펜타토닉 바운스)
  jump: {
    bpm: 138,
    melody: [
      NOTE.C5, NOTE.D5, NOTE.E5, null,
      NOTE.G5, null, NOTE.E5, NOTE.D5,
      NOTE.C5, NOTE.E5, NOTE.G5, NOTE.A5,
      NOTE.G5, null, NOTE.E5, null,
    ],
    bass: [
      NOTE.C3, null, NOTE.G3, null,
      NOTE.A3, null, NOTE.E3, null,
      NOTE.F3, null, NOTE.G3, null,
      NOTE.C3, null, NOTE.G3, null,
    ],
  },
  // 황금 보물찾기 (136 BPM, 두근두근 반짝이는 보물 모험)
  'gold-quest': {
    bpm: 136,
    melody: [
      NOTE.G4, NOTE.C5, NOTE.E5, null,
      NOTE.G5, NOTE.E5, NOTE.D5, null,
      NOTE.A4, NOTE.D5, NOTE.F5, NOTE.E5,
      NOTE.D5, NOTE.B4, NOTE.C5, null,
    ],
    bass: [
      NOTE.C3, null, NOTE.G3, null,
      NOTE.E3, null, NOTE.G3, null,
      NOTE.F3, null, NOTE.D3, null,
      NOTE.G3, null, NOTE.C3, null,
    ],
  },
  // 낚시왕 (122 BPM, 살랑이는 파도와 톡톡 낚시 바운스)
  fishing: {
    bpm: 122,
    melody: [
      NOTE.E5, null, NOTE.D5, NOTE.C5,
      NOTE.G4, null, NOTE.A4, NOTE.C5,
      NOTE.D5, null, NOTE.E5, NOTE.G5,
      NOTE.E5, null, NOTE.C5, null,
    ],
    bass: [
      NOTE.C3, null, NOTE.G3, null,
      NOTE.F3, null, NOTE.C3, null,
      NOTE.G3, null, NOTE.D3, null,
      NOTE.C3, null, NOTE.G3, null,
    ],
  },
  // 하늘 계단 점프 (142 BPM, 폴짝폴짝 하늘로 올라가는 경쾌한 리듬)
  'sky-jump': {
    bpm: 142,
    melody: [
      NOTE.C5, null, NOTE.E5, null,
      NOTE.G5, NOTE.A5, NOTE.G5, null,
      NOTE.F5, null, NOTE.A5, null,
      NOTE.G5, NOTE.E5, NOTE.C5, null,
    ],
    bass: [
      NOTE.C3, NOTE.G3, null, NOTE.C4,
      NOTE.A3, null, NOTE.E3, null,
      NOTE.F3, NOTE.C4, null, NOTE.F3,
      NOTE.G3, null, NOTE.C3, null,
    ],
  },
  // ZEP OX 서바이벌 (134 BPM, 긴장감 있고 발랄한 아레나 퀴즈 리듬)
  'zep-ox': {
    bpm: 134,
    melody: [
      NOTE.A4, NOTE.C5, NOTE.E5, null,
      NOTE.G5, null, NOTE.E5, null,
      NOTE.D5, NOTE.E5, NOTE.F5, NOTE.E5,
      NOTE.D5, null, NOTE.C5, null,
    ],
    bass: [
      NOTE.A3, null, NOTE.E3, null,
      NOTE.C3, null, NOTE.G3, null,
      NOTE.D3, null, NOTE.F3, null,
      NOTE.G3, null, NOTE.A3, null,
    ],
  },
  // 동물 카페 (120 BPM, 경쾌하고 아기자기한 카페 왈츠)
  cafe: {
    bpm: 120,
    melody: [
      NOTE.E5, null, NOTE.G5, NOTE.E5,
      NOTE.D5, null, NOTE.C5, null,
      NOTE.A4, NOTE.C5, NOTE.D5, NOTE.E5,
      NOTE.G5, null, NOTE.E5, null,
    ],
    bass: [
      NOTE.C3, null, NOTE.G3, NOTE.E3,
      NOTE.F3, null, NOTE.C4, NOTE.A3,
      NOTE.D3, null, NOTE.G3, null,
      NOTE.C3, null, NOTE.G3, null,
    ],
  },
  // 타워 디펜스 (132 BPM, 신나고 용감한 수호 행진)
  'tower-defense': {
    bpm: 132,
    melody: [
      NOTE.C5, NOTE.C5, NOTE.G5, null,
      NOTE.E5, NOTE.F5, NOTE.G5, null,
      NOTE.A5, NOTE.G5, NOTE.F5, NOTE.E5,
      NOTE.D5, NOTE.G5, NOTE.C5, null,
    ],
    bass: [
      NOTE.C3, null, NOTE.G3, null,
      NOTE.C3, null, NOTE.E3, null,
      NOTE.F3, null, NOTE.D3, null,
      NOTE.G3, null, NOTE.C3, null,
    ],
  },
  // 무궁화 꽃이 피었습니다 (128 BPM, 긴장감 있고 귀여운 숨바꼭질 리듬)
  'red-light': {
    bpm: 128,
    melody: [
      NOTE.E5, null, NOTE.E5, null,
      NOTE.G5, NOTE.E5, NOTE.D5, null,
      NOTE.C5, null, NOTE.D5, NOTE.E5,
      NOTE.G5, null, null, null,
    ],
    bass: [
      NOTE.A3, null, NOTE.E3, null,
      NOTE.A3, null, NOTE.G3, null,
      NOTE.F3, null, NOTE.G3, null,
      NOTE.A3, null, NOTE.E3, null,
    ],
  },
};

let bgmActive = false;
let bgmMode: BgmMode | null = null;
let bgmMuted = false;
let bgmStepIndex = 0;
let bgmTimerId: ReturnType<typeof setInterval> | null = null;

function clearBgmTimer(): void {
  if (bgmTimerId !== null) {
    clearInterval(bgmTimerId);
    bgmTimerId = null;
  }
}

/** 포근하고 맑은 오르골·칼림바 느낌의 대기화면 멜로디 음 */
function playKalimbaNote(ctx: AudioContext, freq: number): void {
  if (bgmVolume <= 0 || ctx.state !== 'running') return;
  const now = ctx.currentTime + 0.006;
  const duration = 0.56;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.058 * bgmVolume), now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(getMasterOutput(ctx));
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/** 잔잔하게 깔리는 대기화면 저음 패드/하프 음 */
function playCalmBassNote(ctx: AudioContext, freq: number): void {
  if (bgmVolume <= 0 || ctx.state !== 'running') return;
  const now = ctx.currentTime + 0.006;
  const duration = 0.64;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.042 * bgmVolume), now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(getMasterOutput(ctx));
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/** 마림바/실로폰 느낌의 부드럽고 통통 튀는 멜로디 음 */
function playMarimbaNote(ctx: AudioContext, freq: number, stepSeconds: number): void {
  if (bgmVolume <= 0 || ctx.state !== 'running') return;
  const now = ctx.currentTime + 0.006;
  const duration = Math.min(0.2, stepSeconds * 0.82);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.072 * bgmVolume), now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(getMasterOutput(ctx));
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** 둥글고 탄력 있는 스타카토 베이스 음 */
function playBounceBassNote(ctx: AudioContext, freq: number, stepSeconds: number): void {
  if (bgmVolume <= 0 || ctx.state !== 'running') return;
  const now = ctx.currentTime + 0.006;
  const duration = Math.min(0.15, stepSeconds * 0.65);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.055 * bgmVolume), now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(getMasterOutput(ctx));
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playCurrentBgmStep(): void {
  if (!bgmActive || bgmMuted || !bgmMode) {
    return;
  }

  // 탭이 백그라운드이거나 AudioContext가 suspended 상태면 절대 예약하지 않는다!
  // (suspended 상태에서 예약이 쌓이면 버튼 클릭 시 한꺼번에 폭발하는 큰 소음의 원인이 됨)
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') {
    return;
  }

  const pattern = BGM_PATTERNS[bgmMode];
  const effectiveBpm = pattern.bpm * bgmTempoMultiplier;
  const stepSeconds = 60 / effectiveBpm / 2;
  const idx = bgmStepIndex % pattern.melody.length;
  bgmStepIndex = (bgmStepIndex + 1) % pattern.melody.length;

  try {
    const isCalm = pattern.style === 'calm';
    const melodyFreq = pattern.melody[idx];
    if (melodyFreq !== null) {
      if (isCalm) {
        playKalimbaNote(ctx, melodyFreq);
      } else {
        playMarimbaNote(ctx, melodyFreq, stepSeconds);
      }
    }

    const bassFreq = pattern.bass[idx];
    if (bassFreq !== null) {
      if (isCalm) {
        playCalmBassNote(ctx, bassFreq);
      } else {
        playBounceBassNote(ctx, bassFreq, stepSeconds);
      }
    }
  } catch {
    // 오디오 스케줄링 오류는 게임 진행을 막지 않도록 무시
  }
}

function startBgmScheduler(playImmediately = true): void {
  clearBgmTimer();

  if (!bgmActive || bgmMuted || !bgmMode) {
    return;
  }

  // AudioContext 미지원(SSR/jsdom 등) 환경에서는 타이머를 띄우지 않고 안전하게 무시
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  const pattern = BGM_PATTERNS[bgmMode];
  const effectiveBpm = pattern.bpm * bgmTempoMultiplier;
  const stepMs = Math.max(60, Math.round((60 / effectiveBpm / 2) * 1000));

  if (playImmediately) {
    playCurrentBgmStep();
  }
  bgmTimerId = setInterval(playCurrentBgmStep, stepMs);
}

/** BGM 템포 배율을 동적으로 조절한다 (예: 피버 타임 1.18배) */
export function setBgmTempoMultiplier(mult: number): void {
  const safeMult = Number.isFinite(mult) ? Math.max(0.5, Math.min(2.0, mult)) : 1.0;
  if (Math.abs(safeMult - bgmTempoMultiplier) < 0.001) {
    return;
  }
  bgmTempoMultiplier = safeMult;
  if (bgmActive && !bgmMuted && bgmMode && bgmTimerId !== null) {
    startBgmScheduler(false);
  }
}

/**
 * 대기화면('lobby') 또는 게임 유형에 맞는 교실용 배경음악 루프를 시작한다.
 * 기존 재생 중인 BGM이 있으면 안전하게 정리하고 새로 시작한다.
 */
export function startBgm(mode: BgmMode, muted: boolean): void {
  clearBgmTimer();
  bgmActive = true;
  bgmMode = mode;
  bgmMuted = muted;
  bgmStepIndex = 0;

  if (!muted) {
    startBgmScheduler();
  }
}

/** 배경음악 루프를 완전히 정지하고 타이머를 정리한다. */
export function stopBgm(): void {
  clearBgmTimer();
  bgmActive = false;
  bgmMode = null;
  bgmStepIndex = 0;
}

/** 배경음악 음소거 상태를 전환한다. 음소거 해제 시 활성 BGM을 다시 재생한다. */
export function setBgmMuted(muted: boolean): void {
  bgmMuted = muted;
  if (muted) {
    clearBgmTimer();
  } else if (bgmActive && bgmMode && bgmTimerId === null) {
    startBgmScheduler();
  }
}

/**
 * 브라우저 자동재생 정책으로 AudioContext가 suspended 상태일 때
 * 첫 클릭/터치 이벤트에서 호출해 즉시 소리가 나오도록 재개한다.
 */
export function resumeBgmIfSuspended(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // 재개 실패는 조용히 무시
    });
  }

  if (bgmActive && !bgmMuted && bgmMode && bgmTimerId === null) {
    startBgmScheduler();
  }
}

/** 현재 배경음악이 실제로 재생 중인지 반환한다. */
export function isBgmPlaying(): boolean {
  return bgmActive && !bgmMuted && bgmTimerId !== null;
}
