export interface TrainingItemMetrics {
  sets: string;
  reps: string;
  duration: string;
  weightKg: string;
  notes: string;
}

/**
 * Serializa métricas estruturadas de treino em uma string limpa para `training_items.details`,
 * preservando compatibilidade total com o schema do banco e itens livres já existentes.
 */
export function formatTrainingDetails(metrics: Partial<TrainingItemMetrics>): string {
  const parts: string[] = [];
  const sets = metrics.sets?.trim() ?? '';
  const reps = metrics.reps?.trim() ?? '';
  const duration = metrics.duration?.trim() ?? '';
  const weightKg = metrics.weightKg?.trim() ?? '';
  const notes = metrics.notes?.trim() ?? '';

  if (sets && reps) {
    parts.push(`${sets}x${reps}`);
  } else if (sets) {
    parts.push(`${sets} séries`);
  } else if (reps) {
    parts.push(`${reps} reps`);
  }

  if (weightKg) {
    const normalized = /kg$/i.test(weightKg) ? weightKg : `${weightKg} kg`;
    parts.push(normalized);
  }

  if (duration) {
    const normalized = /(min|seg|s|h)$/i.test(duration) ? duration : `${duration} min`;
    parts.push(normalized);
  }

  if (notes) {
    parts.push(notes);
  }

  return parts.join(' · ');
}

/**
 * Extrai métricas estruturadas (séries, repetições, tempo, carga e observações)
 * de uma string `details` existente para preencher o formulário de edição.
 */
export function parseTrainingDetails(details: string): TrainingItemMetrics {
  const result: TrainingItemMetrics = {
    sets: '',
    reps: '',
    duration: '',
    weightKg: '',
    notes: '',
  };
  if (!details?.trim()) return result;

  const segments = details
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);
  const remainingNotes: string[] = [];

  for (const seg of segments) {
    const setsRepsMatch = seg.match(/^(\d+)\s*[xX×]\s*([\d–-]+(?:\s*reps?)?)$/i);
    if (setsRepsMatch && !result.sets && !result.reps) {
      result.sets = setsRepsMatch[1];
      result.reps = setsRepsMatch[2].replace(/\s*reps?$/i, '').trim();
      continue;
    }

    const setsOnlyMatch = seg.match(/^(\d+)\s*s[eé]ries?$/i);
    if (setsOnlyMatch && !result.sets) {
      result.sets = setsOnlyMatch[1];
      continue;
    }

    const repsOnlyMatch = seg.match(/^([\d–-]+)\s*reps?$/i);
    if (repsOnlyMatch && !result.reps) {
      result.reps = repsOnlyMatch[1];
      continue;
    }

    const weightMatch = seg.match(/^(\d+(?:[.,]\d+)?)\s*kg$/i);
    if (weightMatch && !result.weightKg) {
      result.weightKg = weightMatch[1];
      continue;
    }

    const durationMatch = seg.match(/^(\d+(?:[.,]\d+)?\s*(?:min|seg|s|h))$/i);
    if (durationMatch && !result.duration) {
      result.duration = durationMatch[1];
      continue;
    }

    remainingNotes.push(seg);
  }

  result.notes = remainingNotes.join(' · ');
  return result;
}
