import type { RoutineCategoryConfig, RoutineWeekData } from '@/types/routine';

export type RoutineCategoryMap = Record<string, RoutineCategoryConfig>;

/** `weekly`: tarefas semanais, grade horária e marcos. `daily`: hábitos diários. */
export type RoutineCategoryScope = 'weekly' | 'daily';

/**
 * Chave reservada em `user_preferences.routine_categories` para a lista dos hábitos diários.
 * Guardar as duas listas no mesmo JSON evita uma coluna nova no banco.
 */
export const DAILY_CATEGORIES_KEY = '__daily';

/** Enquanto o usuário não edita nenhuma categoria, as duas listas são a mesma. */
export function getDailyCategories(
  routine: Pick<RoutineWeekData, 'categories' | 'dailyCategories'>,
): RoutineCategoryMap {
  return routine.dailyCategories ?? routine.categories;
}

/**
 * Altera só a lista do escopo informado. A outra é gravada como estava,
 * para que a primeira edição já separe as duas.
 */
export function updateCategoriesInScope(
  routine: Pick<RoutineWeekData, 'categories' | 'dailyCategories'>,
  scope: RoutineCategoryScope,
  update: (current: RoutineCategoryMap) => RoutineCategoryMap,
): { categories: RoutineCategoryMap; dailyCategories: RoutineCategoryMap } {
  const daily = getDailyCategories(routine);
  return scope === 'daily'
    ? { categories: routine.categories, dailyCategories: update(daily) }
    : { categories: update(routine.categories), dailyCategories: daily };
}

export function packRoutineCategories(
  routine: Pick<RoutineWeekData, 'categories' | 'dailyCategories'>,
): Record<string, unknown> {
  return routine.dailyCategories
    ? { ...routine.categories, [DAILY_CATEGORIES_KEY]: routine.dailyCategories }
    : { ...routine.categories };
}
