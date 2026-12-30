/**
 * Utilitários compartilhados para validação e formatação de captura de áudio
 * (MediaRecorder -> POST /api/assistant/transcribe -> Groq Whisper).
 */

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB (limite Groq é 25 MB)
export const MIN_AUDIO_BYTES = 400; // Áudio vazio/instantâneo sem conteúdo útil

export const SUPPORTED_AUDIO_MIMES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/x-m4a',
  'audio/m4a',
  'audio/flac',
  'video/webm', // Alguns browsers reportam container webm como video/webm
] as const;

export function normalizeAudioMime(rawMime: string | null | undefined): string {
  if (!rawMime || typeof rawMime !== 'string') return 'audio/webm';
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'video/webm') return 'audio/webm';
  return base || 'audio/webm';
}

export function isSupportedAudioMime(rawMime: string | null | undefined): boolean {
  if (!rawMime || !rawMime.trim()) return true; // fallback para audio/webm
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  return (SUPPORTED_AUDIO_MIMES as readonly string[]).includes(base);
}

export function extensionForAudioMime(rawMime: string | null | undefined): string {
  const mime = normalizeAudioMime(rawMime);
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('flac')) return 'flac';
  return 'webm';
}

export function normalizeWhisperLanguage(raw: unknown): 'pt' | 'en' {
  if (typeof raw !== 'string') return 'pt';
  const lower = raw.trim().toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  return 'pt';
}

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeTranscriptText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim();
}

export type AudioValidationResult =
  | { ok: true; mimeType: string; filename: string }
  | { ok: false; code: 'empty_audio' | 'too_large' | 'unsupported_format'; message: string };

export function validateAudioBlobMeta(meta: {
  size: number;
  type?: string | null;
}): AudioValidationResult {
  if (!Number.isFinite(meta.size) || meta.size < MIN_AUDIO_BYTES) {
    return {
      ok: false,
      code: 'empty_audio',
      message: 'Nenhum som foi captado. Fale perto do microfone e tente novamente.',
    };
  }
  if (meta.size > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      code: 'too_large',
      message: 'O áudio gravado excede o limite de 10 MB. Grave um trecho mais curto.',
    };
  }
  if (!isSupportedAudioMime(meta.type)) {
    return {
      ok: false,
      code: 'unsupported_format',
      message: 'Formato de áudio não suportado para transcrição.',
    };
  }
  const mimeType = normalizeAudioMime(meta.type);
  const ext = extensionForAudioMime(mimeType);
  return { ok: true, mimeType, filename: `recording.${ext}` };
}
