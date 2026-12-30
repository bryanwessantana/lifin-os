'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  extensionForAudioMime,
  formatRecordingDuration,
  MIN_AUDIO_BYTES,
  normalizeAudioMime,
} from '@/lib/audioTranscription';

const MAX_RECORDING_SECONDS = 90;

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function pickSupportedRecorderMime(): string | undefined {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return undefined;
  }
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  return PREFERRED_MIME_TYPES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

async function classifyGetUserMediaError(
  err: unknown,
  isEn: boolean,
): Promise<string> {
  const error = err as { name?: string; message?: string } | null;
  const name = error?.name ?? '';
  const rawMsg = error?.message ?? '';

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return isEn
      ? 'No microphone was found on this device. Connect a microphone or type your message.'
      : 'Nenhum microfone encontrado neste dispositivo. Conecte um microfone ou digite.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return isEn
      ? 'Your microphone is in use by another app. Close it and try again.'
      : 'O microfone está em uso por outro aplicativo. Feche-o e tente novamente.';
  }
  if (name === 'AbortError') {
    return isEn
      ? 'Microphone request was cancelled. Tap the mic again to allow.'
      : 'Solicitação de microfone cancelada. Toque no microfone novamente para permitir.';
  }
  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
  ) {
    let permState: PermissionState | null = null;
    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        permState = status.state;
      }
    } catch {
      // Safari/iOS pode não suportar permissions.query('microphone')
    }
    const looksDismissed =
      /dismiss/i.test(rawMsg) || /cancel/i.test(rawMsg) || permState === 'prompt';
    if (looksDismissed && permState !== 'denied') {
      return isEn
        ? 'Microphone prompt was dismissed. Tap the mic again and choose Allow.'
        : 'Você fechou o aviso de permissão do microfone. Toque novamente e clique em Permitir.';
    }
    return isEn
      ? 'Microphone access is blocked in your browser. Allow it in the address bar site settings.'
      : 'Permissão de microfone bloqueada no navegador. Libere o microfone nas configurações do site na barra de endereço.';
  }
  return isEn
    ? 'Could not activate the microphone on this device. Please try again.'
    : 'Não foi possível ativar o microfone neste dispositivo. Tente novamente.';
}

export interface UseAudioRecorderOptions {
  language?: 'pt-BR' | 'en';
  onTranscript: (text: string) => void;
}

export function useAudioRecorder({
  language = 'pt-BR',
  onTranscript,
}: UseAudioRecorderOptions) {
  const isEn = language === 'en';
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const stopTracksAndTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      stopTracksAndTimer();
    };
  }, [stopTracksAndTimer]);

  const transcribeBlob = useCallback(
    async (blob: Blob) => {
      if (blob.size < MIN_AUDIO_BYTES) {
        setError(
          isEn
            ? 'No sound was captured. Speak closer to the microphone and try again.'
            : 'Nenhum som foi captado. Fale perto do microfone e tente novamente.',
        );
        return;
      }

      setIsTranscribing(true);
      try {
        const mimeType = normalizeAudioMime(blob.type);
        const ext = extensionForAudioMime(mimeType);
        const formData = new FormData();
        formData.append('file', blob, `recording.${ext}`);
        formData.append('language', isEn ? 'en' : 'pt');

        const res = await fetch('/api/assistant/transcribe', {
          method: 'POST',
          credentials: 'same-origin',
          body: formData,
        });

        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          text?: string;
          message?: string;
        } | null;

        if (!res.ok || !payload?.text) {
          setError(
            payload?.message ||
              (isEn
                ? 'Could not transcribe the audio right now. Please try again.'
                : 'Não foi possível transcrever o áudio agora. Tente novamente.'),
          );
          return;
        }

        onTranscriptRef.current(payload.text);
      } catch {
        setError(
          isEn
            ? 'Connection failed while transcribing audio. Please try again.'
            : 'Falha de conexão ao transcrever o áudio. Tente novamente.',
        );
      } finally {
        setIsTranscribing(false);
      }
    },
    [isEn],
  );

  const stopAndTranscribe = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsRecording(false);
      stopTracksAndTimer();
      return;
    }
    cancelledRef.current = false;
    setIsRecording(false);
    try {
      recorder.stop();
    } catch {
      stopTracksAndTimer();
    }
  }, [stopTracksAndTimer]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    setIsRecording(false);
    setElapsedSeconds(0);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    chunksRef.current = [];
    stopTracksAndTimer();
  }, [stopTracksAndTimer]);

  const startRecording = useCallback(async () => {
    setError(null);

    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      setError(
        isEn
          ? 'Microphone is unavailable in this environment.'
          : 'Microfone indisponível neste ambiente.',
      );
      return;
    }

    if (!window.isSecureContext) {
      setError(
        isEn
          ? 'Microphone access requires a secure connection (HTTPS).'
          : 'O acesso ao microfone exige uma conexão segura (HTTPS).',
      );
      return;
    }

    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        isEn
          ? 'Audio recording is not supported in this browser.'
          : 'Gravação de áudio não suportada neste navegador.',
      );
      return;
    }

    try {
      // Chamada direta dentro do gesto de clique do usuário (exigência Safari/iOS e Chrome)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setIsRecording(false);
        stopTracksAndTimer();
        setError(
          isEn
            ? 'An error occurred while recording audio.'
            : 'Ocorreu um erro durante a gravação do áudio.',
        );
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const recordedChunks = chunksRef.current;
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        stopTracksAndTimer();
        setIsRecording(false);
        setElapsedSeconds(0);

        if (wasCancelled) return;
        const blob = new Blob(recordedChunks, { type: finalMime });
        void transcribeBlob(blob);
      };

      mediaRecorderRef.current = recorder;
      setElapsedSeconds(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            stopAndTranscribe();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      stopTracksAndTimer();
      setIsRecording(false);
      setError(await classifyGetUserMediaError(err, isEn));
    }
  }, [isEn, stopAndTranscribe, stopTracksAndTimer, transcribeBlob]);

  const toggleRecording = useCallback(() => {
    if (isTranscribing) return;
    if (isRecording) {
      stopAndTranscribe();
    } else {
      void startRecording();
    }
  }, [isRecording, isTranscribing, startRecording, stopAndTranscribe]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isRecording,
    isTranscribing,
    elapsedSeconds,
    formattedDuration: formatRecordingDuration(elapsedSeconds),
    error,
    clearError,
    startRecording,
    stopAndTranscribe,
    cancelRecording,
    toggleRecording,
  };
}
