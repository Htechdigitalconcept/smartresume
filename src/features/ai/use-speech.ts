/**
 * Browser speech for the conversation drafter: questions can be read aloud
 * (speechSynthesis) and answers dictated (SpeechRecognition). Both are
 * feature-detected — where recognition is unavailable (e.g. Firefox), the
 * UI simply offers typing, which always works.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  isFinal: boolean;
  [index: number]: RecognitionAlternative;
}
interface RecognitionEventLike {
  results: { [index: number]: RecognitionResult };
}
interface RecognitionErrorEvent {
  error: string;
}
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Whether this browser can turn speech into text. */
export function speechRecognitionSupported(): boolean {
  return recognitionCtor() !== null;
}

export function stopSpeaking(): void {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // Speech is a nicety; never let it break the flow.
  }
}

/** Reads a question aloud. No-op where synthesis is unavailable. */
export function speak(text: string): void {
  try {
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  } catch {
    // As above.
  }
}

const errorMessageFor = (error: string): string => {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow it in the browser address bar, or just type your answer.';
    case 'no-speech':
      return 'I didn’t hear anything — tap the mic and try again, or type.';
    case 'network':
      return 'The browser’s speech service couldn’t be reached. Typing works everywhere.';
    case 'aborted':
      return 'Listening stopped.';
    default:
      return 'Voice input hit a problem. Typing works everywhere.';
  }
};

export interface SpeechInput {
  supported: boolean;
  listening: boolean;
  /** Latest interim (still-being-spoken) words, for live display. */
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
  toggle: () => void;
}

/**
 * Dictation into the answer box. Final transcripts are handed to `onFinal`;
 * interim words stream via `interim` so the user sees what was heard.
 */
export function useSpeechInput(onFinal: (text: string) => void): SpeechInput {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<RecognitionLike | null>(null);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Already stopped.
    }
    recognitionRef.current = null;
    setListening(false);
    setInterim('');
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    stopSpeaking();
    try {
      recognitionRef.current?.abort();
    } catch {
      // Fresh instance below anyway.
    }
    const recognition = new Ctor();
    recognition.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      let sawFinal = '';
      let sawInterim = '';
      for (let i = 0; ; i++) {
        const result = event.results[i];
        if (!result) break;
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) sawFinal += transcript;
        else sawInterim += transcript;
      }
      if (sawInterim) setInterim(sawInterim);
      if (sawFinal) {
        setInterim('');
        onFinal(sawFinal.trim());
      }
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') setError(errorMessageFor(event.error));
      setListening(false);
      setInterim('');
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setListening(false);
      setInterim('');
      if (recognitionRef.current === recognition) recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    setError(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError(errorMessageFor('network'));
      recognitionRef.current = null;
    }
  }, [onFinal]);

  const toggle = useCallback(() => {
    if (recognitionRef.current) stop();
    else start();
  }, [start, stop]);

  useEffect(() => stop, [stop]);

  return { supported: speechRecognitionSupported(), listening, interim, error, start, stop, toggle };
}
