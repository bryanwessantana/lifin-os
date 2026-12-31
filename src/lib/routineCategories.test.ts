import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyRoutineWeekData } from './emptyState';
import {
  DAILY_CATEGORIES_KEY,
  getDailyCategories,
  packRoutineCategories,
  updateCategoriesInScope,
} from './routineCategories';
import {
  calculateRoutineConsistencyStreak,
  moveWeeklyTaskToWeek,
  switchRoutineWeek,
  upsertWeekSnapshot,
} from './routineHistory';
import { validateWeeklyTaskPatch } from './server/dataValidation';
import type { RoutineWeekData, WeeklyTask } from '../types/routine';

const WEEK = '2026-12-14';
const NEXT = '2026-12-21';

const task = (id: string, isCompleted = false): WeeklyTask => ({
  id,
  title: `Tarefa ${id}`,
  category: 'ESTUDOS',
  targetCount: 1,
  completedCount: isCompleted ? 1 : 0,
  progressPercent: isCompleted ? 100 : 0,
  isCompleted,
  priority: 'MEDIA',
});

const routine = (): RoutineWeekData => ({
  ...createEmptyRoutineWeekData(),
  weeklyTasks: [task('a'), task('b'), task('c', true)],
  dailyTasks: [
    {
      id: 'h1',
      order: 1,
      title: 'Ler',
      category: 'ESTUDOS',
      targetDaysPerWeek: 7,
      days: { SEG: true, TER: true, QUA: true, QUI: true, SEX: true, SAB: true, DOM: true },
    },
  ],
});

const ids = (r: RoutineWeekData) => r.weeklyTasks.map((t) => t.id).sort();

describe('categorias semanais e diárias', () => {
  it('usa a mesma lista até a primeira edição e depois separa as duas', () => {
    const base = routine();
    assert.equal(getDailyCategories(base), base.categories);

    const rename = (label: string) => (map: RoutineWeekData['categories']) => ({
      ...map,
      ESTUDOS: { ...map.ESTUDOS, label },
    });
    const weeklyEdited = { ...base, ...updateCategoriesInScope(base, 'weekly', rename('Entregas')) };
    assert.equal(weeklyEdited.categories.ESTUDOS.label, 'Entregas');
    assert.equal(getDailyCategories(weeklyEdited).ESTUDOS.label, base.categories.ESTUDOS.label);

    const both = {
      ...weeklyEdited,
      ...updateCategoriesInScope(weeklyEdited, 'daily', rename('Leitura')),
    };
    assert.equal(both.categories.ESTUDOS.label, 'Entregas');
    assert.equal(getDailyCategories(both).ESTUDOS.label, 'Leitura');
  });

  it('só grava a lista diária quando ela existe', () => {
    const base = routine();
    assert.equal(DAILY_CATEGORIES_KEY in packRoutineCategories(base), false);
    const packed = packRoutineCategories({ ...base, dailyCategories: base.categories });
    assert.deepEqual(packed[DAILY_CATEGORIES_KEY], base.categories);
  });
});

describe('mover tarefas para a próxima semana', () => {
  it('move uma tarefa e, ao abrir a semana, mantém hábitos zerados e as demais em aberto', () => {
    const moved = moveWeeklyTaskToWeek(routine(), 'a', NEXT);
    assert.deepEqual(ids(moved), ['b', 'c']);
    assert.equal(moved.weekHistory?.[NEXT].tasksOnly, true);

    const next = switchRoutineWeek(moved, WEEK, NEXT, { rollover: true });
    assert.deepEqual(ids(next), ['a', 'b']);
    assert.equal(next.dailyTasks.length, 1);
    assert.equal(next.dailyTasks[0].days.SEG, false);
    assert.equal(next.weekHistory?.[NEXT].tasksOnly, undefined);
    assert.deepEqual(next.weekHistory?.[WEEK].weeklyTasks.map((t) => t.id), ['b', 'c']);
  });

  it('acrescenta as tarefas em aberto a uma semana já aberta, sem duplicar ao repetir', () => {
    let n = 0;
    const options = { rollover: true, makeTaskId: () => `novo-${(n += 1)}` };
    const opened = upsertWeekSnapshot({ ...routine(), weeklyTasks: [task('x')] }, NEXT);
    const current = { ...routine(), weekHistory: opened.weekHistory };

    const once = switchRoutineWeek(current, WEEK, NEXT, options);
    assert.deepEqual(ids(once), ['novo-1', 'novo-2', 'x']);
    const back = switchRoutineWeek(once, NEXT, WEEK);
    assert.equal(switchRoutineWeek(back, WEEK, NEXT, options).weeklyTasks.length, 3);
  });

  it('não interrompe a sequência de semanas ao planejar a próxima', () => {
    const done = { ...routine(), weeklyTasks: [task('c', true), task('a'), task('d', true)] };
    const before = calculateRoutineConsistencyStreak(done, WEEK);
    const moved = moveWeeklyTaskToWeek(done, 'a', NEXT);
    assert.equal(before.consecutiveWeeks, 1);
    assert.deepEqual(calculateRoutineConsistencyStreak(moved, WEEK), before);
  });

  it('valida a semana de destino na API', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const ok = validateWeeklyTaskPatch({ id, weekStartDate: NEXT });
    assert.equal(ok.ok && ok.data.updates.weekStartDate, NEXT);
    assert.equal(validateWeeklyTaskPatch({ id, weekStartDate: 'amanhã' }).ok, false);
  });
});
