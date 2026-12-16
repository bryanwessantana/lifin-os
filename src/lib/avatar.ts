export const AVATAR_ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export const AVATAR_MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB
export const AVATAR_OUTPUT_SIZE = 256;

export type AvatarValidationError = 'type' | 'size';

/**
 * Valida antes de decodificar. SVG fica de fora de propósito: pode conter script.
 */
export function validateAvatarFile(file: { type: string; size: number }): AvatarValidationError | null {
  if (!(AVATAR_ACCEPTED_TYPES as readonly string[]).includes(file.type)) return 'type';
  if (file.size > AVATAR_MAX_INPUT_BYTES) return 'size';
  return null;
}

export const AVATAR_ERROR_MESSAGES: Record<AvatarValidationError | 'decode', string> = {
  type: 'Formato não suportado. Use PNG, JPG, WEBP ou GIF.',
  size: 'Imagem acima de 5 MB.',
  decode: 'Não foi possível ler a imagem.',
};

/** Recorte quadrado centralizado (cover). */
export function computeCenterCrop(width: number, height: number) {
  const side = Math.min(width, height);
  return { sx: (width - side) / 2, sy: (height - side) / 2, side };
}

/**
 * Decodifica a imagem, recorta ao centro, redimensiona para 256×256 e
 * re-codifica em JPEG. A re-codificação descarta metadados (EXIF/GPS) e
 * garante que o data URL salvo é um bitmap limpo e pequeno (~15–40 KB).
 */
export async function processAvatarFile(file: File): Promise<string> {
  const invalid = validateAvatarFile(file);
  if (invalid) throw new Error(AVATAR_ERROR_MESSAGES[invalid]);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(AVATAR_ERROR_MESSAGES.decode);
  }

  const { sx, sy, side } = computeCenterCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_OUTPUT_SIZE;
  canvas.height = AVATAR_OUTPUT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(AVATAR_ERROR_MESSAGES.decode);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
  bitmap.close();

  return canvas.toDataURL('image/jpeg', 0.86);
}

/** Aceita apenas data URLs de imagem raster ou URLs https (storage futuro). */
export function isSafeAvatarSrc(src: string | undefined): src is string {
  if (!src) return false;
  return /^data:image\/(png|jpeg|webp|gif);base64,/.test(src) || /^https:\/\//.test(src);
}

export function deriveInitials(name: string, fallback = 'LF'): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  return initials || fallback;
}
