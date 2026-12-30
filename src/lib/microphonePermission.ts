/**
 * Helper client-side para solicitar acesso ao microfone diretamente dentro do
 * gesto de clique (exigência do Safari/iOS e Chrome) e classificar os erros
 * reais de permissão, cancelamento ou ausência de dispositivo.
 */
export type MicrophoneAccessResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | 'unsupported'
        | 'insecure_context'
        | 'blocked'
        | 'dismissed'
        | 'not_found'
        | 'in_use'
        | 'unknown';
      message: string;
    };

export async function requestMicrophonePermission(
  language: 'pt-BR' | 'en' = 'pt-BR',
): Promise<MicrophoneAccessResult> {
  const isEn = language === 'en';

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      ok: false,
      code: 'unsupported',
      message: isEn
        ? 'Microphone is not available in this environment.'
        : 'Microfone indisponível neste ambiente.',
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      code: 'insecure_context',
      message: isEn
        ? 'Microphone access requires a secure connection (HTTPS).'
        : 'O acesso ao microfone exige uma conexão segura (HTTPS).',
    };
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      ok: false,
      code: 'unsupported',
      message: isEn
        ? 'This browser does not support audio capture. Please type or upload a photo.'
        : 'Este navegador não suporta captura de áudio. Digite ou envie uma foto.',
    };
  }

  try {
    // Chamada direta dentro do gesto de clique do usuário (sem await anterior)
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) {
      track.stop();
    }
    return { ok: true };
  } catch (err) {
    const error = err as { name?: string; message?: string } | null;
    const name = error?.name ?? '';
    const rawMsg = error?.message ?? '';

    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        ok: false,
        code: 'not_found',
        message: isEn
          ? 'No microphone was found on this device. Connect a microphone or type your message.'
          : 'Nenhum microfone encontrado neste dispositivo. Conecte um microfone ou use texto/foto.',
      };
    }

    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return {
        ok: false,
        code: 'in_use',
        message: isEn
          ? 'Your microphone is currently in use by another app. Close it and try again.'
          : 'O microfone está em uso por outro aplicativo. Feche-o e tente novamente.',
      };
    }

    if (name === 'AbortError') {
      return {
        ok: false,
        code: 'dismissed',
        message: isEn
          ? 'Microphone request was cancelled. Tap the mic again to allow.'
          : 'Solicitação de microfone cancelada. Toque no microfone novamente para permitir.',
      };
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
        /dismiss/i.test(rawMsg) ||
        /cancel/i.test(rawMsg) ||
        permState === 'prompt';

      if (looksDismissed && permState !== 'denied') {
        return {
          ok: false,
          code: 'dismissed',
          message: isEn
            ? 'Microphone prompt was dismissed. Tap the mic again and choose Allow.'
            : 'Você fechou o aviso de permissão do microfone. Toque novamente e clique em Permitir.',
        };
      }

      return {
        ok: false,
        code: 'blocked',
        message: isEn
          ? 'Microphone access is blocked in your browser. Click the site settings icon in the address bar to allow it.'
          : 'Permissão de microfone bloqueada no navegador. Libere o microfone nas configurações do site na barra de endereço.',
      };
    }

    return {
      ok: false,
      code: 'unknown',
      message: isEn
        ? 'Could not activate the microphone right now. Please try again.'
        : 'Não foi possível ativar o microfone neste dispositivo. Tente novamente.',
    };
  }
}
