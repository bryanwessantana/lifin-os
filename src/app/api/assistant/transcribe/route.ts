import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { integrationConnections } from '@/db/schema';
import {
  MAX_AUDIO_BYTES,
  normalizeWhisperLanguage,
  sanitizeTranscriptText,
  validateAudioBlobMeta,
} from '@/lib/audioTranscription';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import { getSession, requireSession } from '@/lib/server/auth';
import { decryptSecretEnvelope } from '@/lib/server/crypto';

const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const WHISPER_MODEL = 'whisper-large-v3-turbo';

async function resolveGroqApiKey(userId: string | null): Promise<string | null> {
  // 1. Chave gerenciada do servidor (padrão)
  const serverKey = process.env.GROQ_API_KEY?.trim();
  if (serverKey) return serverKey;

  // 2. Fallback: chave BYOK da Groq salva pelo usuário autenticado
  if (!userId) return null;
  try {
    const [row] = await db
      .select({
        providerId: integrationConnections.providerId,
        status: integrationConnections.status,
        accessTokenEnc: integrationConnections.accessTokenEnc,
        encryptionIv: integrationConnections.encryptionIv,
        encryptionAuthTag: integrationConnections.encryptionAuthTag,
        encryptionKeyVersion: integrationConnections.encryptionKeyVersion,
      })
      .from(integrationConnections)
      .where(
        and(
          eq(integrationConnections.userId, userId),
          eq(integrationConnections.integrationId, 'ai'),
        ),
      )
      .limit(1);

    if (
      row &&
      row.providerId === 'groq' &&
      row.status === 'connected' &&
      row.accessTokenEnc &&
      row.encryptionIv &&
      row.encryptionAuthTag
    ) {
      return decryptSecretEnvelope(
        {
          version: row.encryptionKeyVersion,
          iv: row.encryptionIv,
          authTag: row.encryptionAuthTag,
          ciphertext: row.accessTokenEnc,
        },
        { aad: `${userId}:ai` },
      );
    }
  } catch {
    // Ignora falha de leitura de BYOK e cai no aviso amigável
  }

  return null;
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_AUDIO_BYTES + 256 * 1024) {
    return Response.json(
      {
        error: 'audio_too_large',
        message: 'O áudio enviado excede o limite de 10 MB.',
      },
      { status: 413 },
    );
  }

  const session = await getSession(request);
  if (!session && !isLocalDemoAllowed()) {
    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: 'invalid_form_data', message: 'Envie o áudio como multipart/form-data.' },
      { status: 400 },
    );
  }

  const rawFile = formData.get('file') ?? formData.get('audio');
  if (!(rawFile instanceof Blob)) {
    return Response.json(
      { error: 'missing_audio', message: 'Nenhum arquivo de áudio foi recebido.' },
      { status: 400 },
    );
  }

  const validation = validateAudioBlobMeta({ size: rawFile.size, type: rawFile.type });
  if (!validation.ok) {
    return Response.json(
      { error: validation.code, message: validation.message },
      { status: 400 },
    );
  }

  const language = normalizeWhisperLanguage(formData.get('language'));
  const apiKey = await resolveGroqApiKey(session?.user.id ?? null);

  if (!apiKey) {
    return Response.json(
      {
        error: 'transcription_not_configured',
        message:
          'Transcrição por voz indisponível no servidor (configure GROQ_API_KEY ou uma chave Groq em Configurações > IA).',
      },
      { status: 503 },
    );
  }

  try {
    const audioBuffer = await rawFile.arrayBuffer();
    const groqForm = new FormData();
    groqForm.append(
      'file',
      new Blob([audioBuffer], { type: validation.mimeType }),
      validation.filename,
    );
    groqForm.append('model', WHISPER_MODEL);
    groqForm.append('language', language);
    groqForm.append('response_format', 'json');
    groqForm.append('temperature', '0');

    const upstream = await fetch(GROQ_TRANSCRIBE_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: groqForm,
    });

    if (!upstream.ok) {
      const errBody = await upstream.text().catch(() => '');
      console.error('[api/assistant/transcribe] Groq Whisper error', {
        status: upstream.status,
        body: errBody.slice(0, 300),
      });
      return Response.json(
        {
          error: 'transcription_failed',
          message:
            upstream.status === 429
              ? 'Limite temporário de transcrição atingido. Aguarde alguns segundos e tente novamente.'
              : 'Não foi possível transcrever o áudio agora. Tente falar novamente ou digite.',
        },
        { status: upstream.status === 429 ? 429 : 502 },
      );
    }

    const payload = (await upstream.json().catch(() => null)) as { text?: string } | null;
    const text = sanitizeTranscriptText(payload?.text);

    if (!text) {
      return Response.json(
        {
          error: 'no_speech_detected',
          message: 'Nenhuma fala reconhecida no áudio. Fale perto do microfone e tente novamente.',
        },
        { status: 422 },
      );
    }

    return Response.json({ ok: true, text, model: WHISPER_MODEL });
  } catch (err) {
    console.error('[api/assistant/transcribe] unexpected error', err);
    return Response.json(
      {
        error: 'transcription_error',
        message: 'Falha ao enviar o áudio para transcrição. Verifique sua conexão e tente novamente.',
      },
      { status: 502 },
    );
  }
}
