/**
 * 브라우저 내장 Web Speech API(SpeechSynthesis) 기반 한국어 문제 읽어주기(TTS) 유틸.
 * 미지원 환경(SSR/jsdom 등)에서는 안전하게 무시한다.
 */

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // 음성 중단 오류는 조용히 무시
  }
}

export function speakKorean(text: string): void {
  const trimmed = text.trim();
  if (!trimmed || !isTtsSupported()) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = 'ko-KR';
    utterance.rate = 0.94;
    utterance.pitch = 1.05;
    window.speechSynthesis.speak(utterance);
  } catch {
    // 브라우저 TTS 재생 오류는 게임 진행을 막지 않도록 무시
  }
}
