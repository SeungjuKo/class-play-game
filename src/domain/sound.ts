import type { GameType, SoundEffectType } from './types';

const SOUND_PREFS_STORAGE_KEY = 'classplay.soundPrefs.v1';

interface SoundPrefs {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
}

function loadSoundPrefs(): SoundPrefs {
  if (typeof window === 'undefined') {
    return { bgmEnabled: true, sfxEnabled: true };
  }
  try {
    const raw = window.localStorage.getItem(SOUND_PREFS_STORAGE_KEY);
    if (!raw) return { bgmEnabled: true, sfxEnabled: true };
    const parsed = JSON.parse(raw) as Partial<SoundPrefs>;
    return {
      bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
    };
  } catch {
    return { bgmEnabled: true, sfxEnabled: true };
  }
}

function saveSoundPrefs(prefs: SoundPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // 스토리지 접근 실패는 무시
  }
}

interface AudioBuses {
  ctx: AudioContext;
  masterGain: GainNode;
  bgmGain: GainNode;
  sfxGain: GainNode;
}

export type SfxCategory = 'collect' | 'jump' | 'hit' | 'ui' | 'fanfare';

const MAX_BGM_BUS_GAIN = 0.18;
const MAX_SFX_BUS_GAIN = 0.25;
const MAX_ACTIVE_SFX_VOICES = 14;
const CATEGORY_MIN_GAP_MS: Record<SfxCategory, number> = {
  collect: 8,
  jump: 18,
  hit: 20,
  ui: 16,
  fanfare: 24,
};

let sharedAudioContext: AudioContext | null = null;
let sharedBuses: AudioBuses | null = null;
let soundPrefs: SoundPrefs = loadSoundPrefs();
let bgmVolume = 0.75;
let sfxVolume = 0.85;
let bgmTempoMultiplier = 1.0;
let bgmHarmonyActive = false;
let duckRecoverTimer: ReturnType<typeof setTimeout> | null = null;
const lastSfxByCategory: Record<SfxCategory, number> = {
  collect: 0,
  jump: 0,
  hit: 0,
  ui: 0,
  fanfare: 0,
};
let activeSfxVoices = 0;
let lifecycleListenersAttached = false;

/**
 * 분리된 오디오 버스 + 마스터 리미터(DynamicsCompressorNode) 구축:
 *   bgmGain (<= 0.18) ──┐
 *                       ├──> masterGain ──> DynamicsCompressorNode ──> destination
 *   sfxGain (<= 0.25) ──┘
 * BGM이 효과음을 덮지 않으며, 동시 타격에도 절대 클리핑/폭음이 발생하지 않는다.
 */
function getAudioBuses(ctx: AudioContext): AudioBuses {
  if (sharedBuses && sharedBuses.ctx === ctx) {
    return sharedBuses;
  }

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.0, ctx.currentTime);

  const bgmGain = ctx.createGain();
  const initialBgmTarget =
    soundPrefs.bgmEnabled && !bgmMuted ? MAX_BGM_BUS_GAIN * bgmVolume : 0.0001;
  bgmGain.gain.setValueAtTime(initialBgmTarget, ctx.currentTime);

  const sfxGain = ctx.createGain();
  const initialSfxTarget = soundPrefs.sfxEnabled ? MAX_SFX_BUS_GAIN * sfxVolume : 0.0001;
  sfxGain.gain.setValueAtTime(initialSfxTarget, ctx.currentTime);

  bgmGain.connect(masterGain);
  sfxGain.connect(masterGain);

  if (typeof ctx.createDynamicsCompressor === 'function') {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(12, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  sharedBuses = { ctx, masterGain, bgmGain, sfxGain };
  return sharedBuses;
}

/** 급격한 볼륨 변화('틱/퍽' 노이즈) 없이 부드럽게 버스 볼륨을 페이드한다. */
function rampBgmBusGain(target: number, timeConstantSec = 0.06): void {
  if (!sharedAudioContext || !sharedBuses) return;
  try {
    const now = sharedAudioContext.currentTime;
    const safeTarget = Math.max(0.0001, Math.min(MAX_BGM_BUS_GAIN, target));
    sharedBuses.bgmGain.gain.setTargetAtTime(safeTarget, now, Math.max(0.015, timeConstantSec));
  } catch {
    // 무시
  }
}

function rampSfxBusGain(target: number, timeConstantSec = 0.04): void {
  if (!sharedAudioContext || !sharedBuses) return;
  try {
    const now = sharedAudioContext.currentTime;
    const safeTarget = Math.max(0.0001, Math.min(MAX_SFX_BUS_GAIN, target));
    sharedBuses.sfxGain.gain.setTargetAtTime(safeTarget, now, Math.max(0.015, timeConstantSec));
  } catch {
    // 무시
  }
}

function unlockIosAudioContext(ctx: AudioContext): void {
  try {
    // iPadOS / iOS Safari 하드웨어 오디오 언락용 1샘플 무음 버퍼 재생
    const silentBuffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = silentBuffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // 무시
  }
}

function attachBrowserAudioLifecycle(): void {
  if (lifecycleListenersAttached || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  lifecycleListenersAttached = true;

  // 1) iPadOS/iOS Safari + PC 브라우저 자동재생 정책 완벽 대응:
  //    touchstart / touchend / pointerdown / click / keydown 시 AudioContext 생성·언락·재개
  const handleUserGesture = () => {
    const ctx = getAudioContext();
    if (!ctx) return;

    const ensureBgmRunning = () => {
      if (bgmActive && !bgmMuted && soundPrefs.bgmEnabled && bgmMode && bgmTimerId === null) {
        if (duckRecoverTimer === null) {
          const buses = getAudioBuses(ctx);
          const now = ctx.currentTime;
          buses.bgmGain.gain.cancelScheduledValues(now);
          buses.bgmGain.gain.setValueAtTime(
            Math.max(0.0001, Math.min(MAX_BGM_BUS_GAIN, MAX_BGM_BUS_GAIN * bgmVolume)),
            now,
          );
        }
        startBgmScheduler(true);
      }
    };

    if (ctx.state === 'suspended') {
      unlockIosAudioContext(ctx);
      ctx
        .resume()
        .then(() => {
          unlockIosAudioContext(ctx);
          ensureBgmRunning();
        })
        .catch(() => {
          // 무시
        });
    } else if (ctx.state === 'running') {
      ensureBgmRunning();
    }
  };

  window.addEventListener('touchstart', handleUserGesture, { passive: true });
  window.addEventListener('touchend', handleUserGesture, { passive: true });
  window.addEventListener('pointerdown', handleUserGesture, { passive: true });
  window.addEventListener('click', handleUserGesture, { passive: true });
  window.addEventListener('keydown', handleUserGesture, { passive: true });

  // 2) 백그라운드 자동 음소거 (태블릿 화면 끄기 / 앱·탭 전환 시 자동 일시정지 & 복귀 시 재개)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      rampBgmBusGain(0.0001, 0.03);
      clearBgmTimer();
    } else if (bgmActive && !bgmMuted && soundPrefs.bgmEnabled) {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      rampBgmBusGain(MAX_BGM_BUS_GAIN * bgmVolume, 0.09);
      if (bgmTimerId === null) {
        startBgmScheduler(false);
      }
    }
  });
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function setBgmVolume(volume: number): void {
  bgmVolume = clampUnit(volume);
  if (soundPrefs.bgmEnabled && !bgmMuted) {
    rampBgmBusGain(MAX_BGM_BUS_GAIN * bgmVolume, 0.05);
  }
}

export function getBgmVolume(): number {
  return bgmVolume;
}

export function setSfxVolume(volume: number): void {
  sfxVolume = clampUnit(volume);
  if (soundPrefs.sfxEnabled) {
    rampSfxBusGain(MAX_SFX_BUS_GAIN * sfxVolume, 0.04);
  }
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
      sharedBuses = null;
      attachBrowserAudioLifecycle();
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

function canTriggerCategory(category: SfxCategory): boolean {
  if (!soundPrefs.sfxEnabled || sfxVolume <= 0) return false;
  const nowMs = performance.now();
  const minGap = CATEGORY_MIN_GAP_MS[category];
  if (
    nowMs - lastSfxByCategory[category] < minGap ||
    activeSfxVoices >= MAX_ACTIVE_SFX_VOICES
  ) {
    return false;
  }
  lastSfxByCategory[category] = nowMs;
  return true;
}

function playSequence(
  ctx: AudioContext,
  steps: ToneStep[],
  category: SfxCategory = 'ui',
  skipThrottleCheck = false,
): void {
  if (!soundPrefs.sfxEnabled || sfxVolume <= 0) {
    return;
  }

  if (!skipThrottleCheck && !canTriggerCategory(category)) {
    return;
  }

  runWhenAudioReady(ctx, (runningCtx) => {
    const { sfxGain } = getAudioBuses(runningCtx);
    const now = runningCtx.currentTime + 0.006;

    for (const step of steps) {
      if (activeSfxVoices >= MAX_ACTIVE_SFX_VOICES) break;
      const osc = runningCtx.createOscillator();
      const gainNode = runningCtx.createGain();
      const start = now + step.startOffset;
      const safeDuration = Math.max(0.03, step.duration);
      const end = start + safeDuration;
      const attackEnd = start + Math.min(0.015, safeDuration * 0.35);
      const peakGain = Math.min(0.95, Math.max(0.05, (step.gain ?? 0.14) * 4.2));

      osc.type = step.type ?? 'sine';
      osc.frequency.setValueAtTime(step.freq, start);
      if (step.slideToFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, step.slideToFreq), end);
      }

      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(peakGain, attackEnd);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gainNode);
      gainNode.connect(sfxGain);

      activeSfxVoices += 1;
      osc.onended = () => {
        activeSfxVoices = Math.max(0, activeSfxVoices - 1);
        try {
          osc.disconnect();
          gainNode.disconnect();
        } catch {
          // 이미 해제된 노드 무시
        }
      };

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
        playSequence(
          ctx,
          [
            { freq: 523.25, startOffset: 0, duration: 0.12, type: 'triangle', gain: 0.14 },
            { freq: 659.25, startOffset: 0.12, duration: 0.12, type: 'triangle', gain: 0.14 },
            { freq: 783.99, startOffset: 0.24, duration: 0.12, type: 'triangle', gain: 0.14 },
            { freq: 1046.5, startOffset: 0.36, duration: 0.38, type: 'sine', gain: 0.18 },
          ],
          'fanfare',
        );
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

/**
 * 메인 로비 3개 메뉴 클릭 시 테마별 입장 효과음 (최대 Gain 0.25 이하 안전 제한)
 * - solo(게임): 경쾌한 도-미-솔-도 게임 스타트 아르페지오
 * - shop(상점): 맑은 상점 문 종소리("딸랑~" 밝은 벨 화음)
 * - room(수업 방): 부드러운 문 열림 슝(Whoosh) + 밝은 학교 종소리 화음
 */
export function playLobbyEnterSound(
  target: 'solo' | 'shop' | 'room',
  muted: boolean,
): void {
  if (muted) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    if (target === 'solo') {
      // 도-미-솔-도! 상승 스타트 아르페지오
      playSequence(ctx, [
        { freq: 523.25, startOffset: 0.0, duration: 0.09, type: 'triangle', gain: 0.15 },
        { freq: 659.25, startOffset: 0.08, duration: 0.09, type: 'triangle', gain: 0.16 },
        { freq: 783.99, startOffset: 0.16, duration: 0.09, type: 'triangle', gain: 0.17 },
        { freq: 1046.5, startOffset: 0.24, duration: 0.3, type: 'sine', gain: 0.2 },
        { freq: 1318.5, startOffset: 0.28, duration: 0.24, type: 'sine', gain: 0.12 },
      ]);
      return;
    }

    if (target === 'shop') {
      // 상점 문 종소리 "딸랑~" 맑은 벨 화음
      playSequence(ctx, [
        { freq: 1318.5, startOffset: 0.0, duration: 0.22, type: 'sine', gain: 0.16 },
        { freq: 1975.5, startOffset: 0.03, duration: 0.26, type: 'sine', gain: 0.13 },
        { freq: 1567.98, startOffset: 0.14, duration: 0.34, type: 'sine', gain: 0.17 },
        { freq: 2093.0, startOffset: 0.17, duration: 0.36, type: 'sine', gain: 0.12 },
      ]);
      return;
    }

    // 수업 방 입구: 부드러운 문 열림 슝(Whoosh) + 밝은 학교 종소리 화음
    playSequence(ctx, [
      {
        freq: 220,
        slideToFreq: 560,
        startOffset: 0.0,
        duration: 0.2,
        type: 'sine',
        gain: 0.12,
      },
      { freq: 523.25, startOffset: 0.18, duration: 0.32, type: 'sine', gain: 0.14 },
      { freq: 659.25, startOffset: 0.24, duration: 0.32, type: 'sine', gain: 0.14 },
      { freq: 783.99, startOffset: 0.3, duration: 0.34, type: 'sine', gain: 0.15 },
      { freq: 1046.5, startOffset: 0.34, duration: 0.38, type: 'triangle', gain: 0.13 },
    ]);
  } catch {
    // 오디오 재생 오류는 무시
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
  if (!soundPrefs.sfxEnabled || sfxVolume <= 0 || activeSfxVoices >= MAX_ACTIVE_SFX_VOICES) {
    return;
  }

  runWhenAudioReady(ctx, (runningCtx) => {
    if (activeSfxVoices >= MAX_ACTIVE_SFX_VOICES) return;
    const { sfxGain } = getAudioBuses(runningCtx);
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
    const peak = Math.min(0.7, Math.max(0.04, options.gain * 3.6));
    const attackEnd = now + Math.min(0.005, safeDuration * 0.25);
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(peak, attackEnd);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + safeDuration);

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(sfxGain);

    activeSfxVoices += 1;
    source.onended = () => {
      activeSfxVoices = Math.max(0, activeSfxVoices - 1);
      try {
        source.disconnect();
        filter.disconnect();
        gainNode.disconnect();
      } catch {
        // 무시
      }
    };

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
    playSequence(
      ctx,
      [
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
      ],
      'jump',
    );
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
    if (!canTriggerCategory('collect')) return;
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

    playSequence(
      ctx,
      [
        { freq: rootFreq, startOffset: 0, duration: 0.12, type: 'triangle', gain: 0.13 },
        { freq: harmonyFreq, startOffset: 0.04, duration: 0.16, type: 'sine', gain: 0.12 },
      ],
      'collect',
      true,
    );

    // 8콤보 이상 달성 시 자동으로 BGM 상성 하모니 레이어 활성화
    if (safeCombo >= 8 && !bgmHarmonyActive) {
      bgmHarmonyActive = true;
    }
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
    if (!canTriggerCategory('hit')) return;
    const pitch = randomPitchFactor(0.05);
    playNoiseBurst(ctx, {
      duration: 0.12,
      filterType: 'lowpass',
      filterFreq: 520,
      gain: 0.16,
    });

    playSequence(
      ctx,
      [
        {
          freq: 160 * pitch,
          slideToFreq: 55 * pitch,
          startOffset: 0,
          duration: 0.16,
          type: 'triangle',
          gain: 0.18,
        },
      ],
      'hit',
      true,
    );
    bgmHarmonyActive = false;
  } catch {
    // 오디오 재생 오류는 무시
  }
}

/**
 * 피버 타임 / 골든 타임 진입 스팅어 SFX + 오디오 더킹(280ms 동안 BGM을 38%로 살짝 낮춰 스팅어를 또렷하게 부각)
 */
export function playFeverStingerSfx(muted: boolean): void {
  if (muted || sfxVolume <= 0) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    if (bgmActive && !bgmMuted && soundPrefs.bgmEnabled) {
      rampBgmBusGain(MAX_BGM_BUS_GAIN * bgmVolume * 0.38, 0.025);
      if (duckRecoverTimer !== null) {
        clearTimeout(duckRecoverTimer);
      }
      duckRecoverTimer = setTimeout(() => {
        duckRecoverTimer = null;
        if (bgmActive && !bgmMuted && soundPrefs.bgmEnabled) {
          rampBgmBusGain(MAX_BGM_BUS_GAIN * bgmVolume, 0.09);
        }
      }, 280);
    }

    bgmHarmonyActive = true;
    playSequence(
      ctx,
      [
        { freq: 523.25, startOffset: 0.0, duration: 0.08, type: 'triangle', gain: 0.15 },
        { freq: 659.25, startOffset: 0.05, duration: 0.08, type: 'triangle', gain: 0.15 },
        { freq: 783.99, startOffset: 0.1, duration: 0.09, type: 'triangle', gain: 0.16 },
        { freq: 1046.5, startOffset: 0.15, duration: 0.14, type: 'sine', gain: 0.18 },
        { freq: 1318.51, startOffset: 0.2, duration: 0.24, type: 'sine', gain: 0.16 },
      ],
      'fanfare',
    );
  } catch {
    // 무시
  }
}

export function setBgmHarmonyActive(active: boolean): void {
  bgmHarmonyActive = active;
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
  // 로비 / 아바타 상점: 밝고 포근한 110 BPM 마림바·실로폰 장난감 상자 4마디 루프
  lobby: {
    bpm: 110,
    style: 'calm',
    melody: [
      NOTE.C5, null, NOTE.E5, NOTE.G5,
      NOTE.A5, null, NOTE.G5, null,
      NOTE.F5, null, NOTE.E5, NOTE.D5,
      NOTE.E5, null, NOTE.C5, null,
    ],
    bass: [
      NOTE.C3, null, null, null,
      NOTE.F3, null, null, null,
      NOTE.D3, null, NOTE.G3, null,
      NOTE.C3, null, NOTE.G3, null,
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
let nextBgmNoteTime = 0;
let bgmTimerId: ReturnType<typeof setInterval> | null = null;

const LOOKAHEAD_TICK_MS = 35;
const SCHEDULE_AHEAD_SEC = 0.11;

function clearBgmTimer(): void {
  if (bgmTimerId !== null) {
    clearInterval(bgmTimerId);
    bgmTimerId = null;
  }
  if (duckRecoverTimer !== null) {
    clearTimeout(duckRecoverTimer);
    duckRecoverTimer = null;
  }
}

/** 포근하고 맑은 마림바/장난감 상자 느낌의 로비 멜로디 음 */
function playKalimbaNote(ctx: AudioContext, freq: number, whenSec?: number): void {
  if (!soundPrefs.bgmEnabled || bgmVolume <= 0 || ctx.state !== 'running') return;
  const { bgmGain } = getAudioBuses(ctx);
  const now = Math.max(ctx.currentTime + 0.004, whenSec ?? ctx.currentTime + 0.006);
  const duration = 0.42;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.62, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(bgmGain);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // 무시
    }
  };
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/** 잔잔하게 깔리는 로비 저음 베이스 음 */
function playCalmBassNote(ctx: AudioContext, freq: number, whenSec?: number): void {
  if (!soundPrefs.bgmEnabled || bgmVolume <= 0 || ctx.state !== 'running') return;
  const { bgmGain } = getAudioBuses(ctx);
  const now = Math.max(ctx.currentTime + 0.004, whenSec ?? ctx.currentTime + 0.006);
  const duration = 0.48;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.45, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(bgmGain);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // 무시
    }
  };
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/** 마림바/실로폰 느낌의 부드럽고 통통 튀는 게임 리드 멜로디 음 */
function playMarimbaNote(
  ctx: AudioContext,
  freq: number,
  stepSeconds: number,
  whenSec?: number,
  peak = 0.68,
): void {
  if (!soundPrefs.bgmEnabled || bgmVolume <= 0 || ctx.state !== 'running') return;
  const { bgmGain } = getAudioBuses(ctx);
  const now = Math.max(ctx.currentTime + 0.004, whenSec ?? ctx.currentTime + 0.006);
  const duration = Math.min(0.2, stepSeconds * 0.82);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(bgmGain);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // 무시
    }
  };
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** 둥글고 탄력 있는 스타카토 게임 베이스 음 */
function playBounceBassNote(
  ctx: AudioContext,
  freq: number,
  stepSeconds: number,
  whenSec?: number,
): void {
  if (!soundPrefs.bgmEnabled || bgmVolume <= 0 || ctx.state !== 'running') return;
  const { bgmGain } = getAudioBuses(ctx);
  const now = Math.max(ctx.currentTime + 0.004, whenSec ?? ctx.currentTime + 0.006);
  const duration = Math.min(0.15, stepSeconds * 0.65);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.52, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(bgmGain);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // 무시
    }
  };
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function scheduleSingleBgmStep(ctx: AudioContext, whenSec: number, stepSeconds: number): void {
  if (!bgmMode) return;
  const pattern = BGM_PATTERNS[bgmMode];
  const idx = bgmStepIndex % pattern.melody.length;
  bgmStepIndex = (bgmStepIndex + 1) % pattern.melody.length;

  // 피버 타임(템포 1.1배 이상) 시 멜로디를 한 옥타브 높이고 장3도 하모니 레이어를 얹어 쾌감 극대화!
  const isFeverBoost = bgmTempoMultiplier >= 1.1;
  const withHarmony = !pattern.style && (isFeverBoost || bgmHarmonyActive);

  try {
    const isCalm = pattern.style === 'calm';
    const rawMelodyFreq = pattern.melody[idx];
    if (rawMelodyFreq !== null) {
      const melodyFreq = isFeverBoost ? Math.min(2200, rawMelodyFreq * 2) : rawMelodyFreq;
      if (isCalm) {
        playKalimbaNote(ctx, melodyFreq, whenSec);
      } else {
        playMarimbaNote(ctx, melodyFreq, stepSeconds, whenSec, 0.68);
        if (withHarmony) {
          const harmonyFreq = Math.min(2600, melodyFreq * 1.25);
          playMarimbaNote(ctx, harmonyFreq, stepSeconds * 0.78, whenSec + 0.004, 0.3);
        }
      }
    }

    const bassFreq = pattern.bass[idx];
    if (bassFreq !== null) {
      if (isCalm) {
        playCalmBassNote(ctx, bassFreq, whenSec);
      } else {
        playBounceBassNote(ctx, bassFreq, stepSeconds, whenSec);
      }
    }
  } catch {
    // 오디오 스케줄링 오류는 게임 진행을 막지 않도록 무시
  }
}

/**
 * AudioContext.currentTime 기반 Look-Ahead 스케줄러:
 * 3D 프레임 드랍으로 메인 스레드가 잠시 지연되어도 하드웨어 오디오 시계에 선행 예약해 박자 지터가 0이다.
 */
function runBgmLookaheadTick(): void {
  if (!bgmActive || bgmMuted || !soundPrefs.bgmEnabled || !bgmMode) {
    return;
  }
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') {
    return;
  }

  const pattern = BGM_PATTERNS[bgmMode];
  const effectiveBpm = pattern.bpm * bgmTempoMultiplier;
  const stepSeconds = Math.max(0.06, 60 / effectiveBpm / 2);

  if (nextBgmNoteTime < ctx.currentTime - 0.15) {
    nextBgmNoteTime = ctx.currentTime + 0.008;
  }

  let guard = 0;
  while (nextBgmNoteTime < ctx.currentTime + SCHEDULE_AHEAD_SEC && guard < 6) {
    scheduleSingleBgmStep(ctx, nextBgmNoteTime, stepSeconds);
    nextBgmNoteTime += stepSeconds;
    guard += 1;
  }
}

function startBgmScheduler(playImmediately = true): void {
  clearBgmTimer();

  if (!bgmActive || bgmMuted || !soundPrefs.bgmEnabled || !bgmMode) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  getAudioBuses(ctx);
  rampBgmBusGain(MAX_BGM_BUS_GAIN * bgmVolume, 0.08);

  const pattern = BGM_PATTERNS[bgmMode];
  const effectiveBpm = pattern.bpm * bgmTempoMultiplier;
  const stepSeconds = Math.max(0.06, 60 / effectiveBpm / 2);
  nextBgmNoteTime = playImmediately ? ctx.currentTime + 0.008 : ctx.currentTime + stepSeconds * 0.5;

  runBgmLookaheadTick();
  bgmTimerId = setInterval(runBgmLookaheadTick, LOOKAHEAD_TICK_MS);
}

/** BGM 템포 배율을 동적으로 조절한다 (예: 피버 타임 1.15배 + 1옥타브 업 + 하모니) */
export function setBgmTempoMultiplier(mult: number): void {
  const safeMult = Number.isFinite(mult) ? Math.max(0.5, Math.min(2.0, mult)) : 1.0;
  if (safeMult < 1.05) {
    bgmHarmonyActive = false;
  }
  if (Math.abs(safeMult - bgmTempoMultiplier) < 0.001) {
    return;
  }
  bgmTempoMultiplier = safeMult;
}

/**
 * 대기화면('lobby') 또는 게임 유형에 맞는 교실용 배경음악 루프를 부드럽게 전환(Crossfade)한다.
 */
export function startBgm(mode: BgmMode, muted = false): void {
  const isSameModeRunning = bgmActive && bgmMode === mode && bgmTimerId !== null && !muted;
  if (isSameModeRunning && soundPrefs.bgmEnabled) {
    return;
  }

  clearBgmTimer();
  bgmActive = true;
  bgmMode = mode;
  bgmMuted = muted;
  bgmStepIndex = 0;
  bgmTempoMultiplier = 1.0;
  bgmHarmonyActive = false;

  if (!muted && soundPrefs.bgmEnabled) {
    rampBgmBusGain(0.0001, 0.02);
    startBgmScheduler(true);
  } else {
    rampBgmBusGain(0.0001, 0.05);
  }
}

/** 배경음악 루프를 0.2초 페이드아웃 후 정지하고 타이머를 정리한다. */
export function stopBgm(): void {
  rampBgmBusGain(0.0001, 0.055);
  clearBgmTimer();
  bgmActive = false;
  bgmMode = null;
  bgmStepIndex = 0;
  bgmTempoMultiplier = 1.0;
  bgmHarmonyActive = false;
}

/** 배경음악 음소거 상태를 전환한다. 음소거 해제 시 활성 BGM을 부드럽게 다시 재생한다. */
export function setBgmMuted(muted: boolean): void {
  bgmMuted = muted;
  if (muted || !soundPrefs.bgmEnabled) {
    rampBgmBusGain(0.0001, 0.05);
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

  if (bgmActive && !bgmMuted && soundPrefs.bgmEnabled && bgmMode && bgmTimerId === null) {
    startBgmScheduler();
  }
}

/** 현재 배경음악이 실제로 재생 중인지 반환한다. */
export function isBgmPlaying(): boolean {
  return bgmActive && !bgmMuted && soundPrefs.bgmEnabled && bgmTimerId !== null;
}

/**
 * 통합 SoundManager (BGM / SFX 분리 버스 + localStorage 영구 저장 + 피버 모드)
 */
export const SoundManager = {
  isBgmEnabled(): boolean {
    return soundPrefs.bgmEnabled;
  },
  isSfxEnabled(): boolean {
    return soundPrefs.sfxEnabled;
  },
  setBgmEnabled(enabled: boolean): void {
    soundPrefs = { ...soundPrefs, bgmEnabled: enabled };
    saveSoundPrefs(soundPrefs);
    if (!enabled) {
      rampBgmBusGain(0.0001, 0.05);
      clearBgmTimer();
    } else if (bgmActive && !bgmMuted && bgmMode) {
      startBgmScheduler(true);
    }
  },
  setSfxEnabled(enabled: boolean): void {
    soundPrefs = { ...soundPrefs, sfxEnabled: enabled };
    saveSoundPrefs(soundPrefs);
    rampSfxBusGain(enabled ? MAX_SFX_BUS_GAIN * sfxVolume : 0.0001, 0.04);
  },
  startBgm(mode: BgmMode, muted = false): void {
    startBgm(mode, muted);
  },
  stopBgm(): void {
    stopBgm();
  },
  setFeverMode(active: boolean): void {
    setBgmTempoMultiplier(active ? 1.15 : 1.0);
  },
  playSfx(type: SoundEffectType, muted = false): void {
    playSoundEffect(type, muted);
  },
};
