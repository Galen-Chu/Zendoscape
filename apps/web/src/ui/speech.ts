/** 語音導引（FR-21）：Web Speech API（zh-TW，ADR-10）。
 * 無中文語音時由 UI 顯示提示並僅顯示文字（掃描疊層本來就有全部文字）。
 */
export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function hasZhVoice(): boolean {
  if (!speechSupported()) return false;
  return window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith('zh'));
}

/** 語音清單在部分瀏覽器非同步載入；訂閱 voiceschanged 直到有結果 */
export function detectZhVoice(onResult: (available: boolean) => void): () => void {
  if (!speechSupported()) {
    onResult(false);
    return () => {};
  }
  const check = () => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      onResult(voices.some((v) => v.lang.toLowerCase().startsWith('zh')));
      return true;
    }
    return false;
  };
  if (check()) return () => {};
  const handler = () => {
    check();
  };
  window.speechSynthesis.addEventListener('voiceschanged', handler);
  // 有些環境（無頭瀏覽器）永遠不觸發：一定次數後放棄並回報無語音
  let tries = 0;
  const timer = setInterval(() => {
    if (check() || ++tries >= 10) {
      clearInterval(timer);
      window.speechSynthesis.removeEventListener('voiceschanged', handler);
      if (tries >= 10) onResult(false);
    }
  }, 300);
  return () => {
    clearInterval(timer);
    window.speechSynthesis.removeEventListener('voiceschanged', handler);
  };
}

/** 唸出站名＋提示語（FR-21）：打斷前一句，避免疊音 */
export function speak(text: string, rate: number): void {
  if (!speechSupported() || !hasZhVoice()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'zh-TW';
  utter.rate = rate;
  const zhVoice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('zh'));
  if (zhVoice) utter.voice = zhVoice;
  synth.speak(utter);
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
