import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHAT_SYSTEM_PROMPT,
  buildCompactChatContext,
  buildLocalChatFallback,
  buildPostActionMetadata,
  parseAssistantChatResponse,
} from './assistantChat';
import {
  getMilestonePhase,
  getMilestoneStatus,
  getMilestoneYears,
  isMilestoneClosed,
  matchesMilestoneFilter,
  sortMilestones,
  toggleMilestoneCompleted,
} from './datedMilestones';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import { extractExplicitDates, mentionsRecurrence, toDateRange } from './explicitDates';
import { buildJsonBackup, mergeBackupData } from './jsonBackup';
import { upsertWeekSnapshot } from './routineHistory';
import { planBackupMigration } from './server/backupMigration';
import { withOutdatedSchemaFallback } from './server/datedMilestones';
import {
  validateDatedMilestoneCreate,
  validateDatedMilestonePatch,
} from './server/dataValidation';
import { DEFAULT_PERFORMANCE_PREFS } from '../types/performance';
import type { DatedMilestone } from '../types/routine';

const TODAY = '2026-12-31';
const UUID = '11111111-1111-4111-8111-111111111111';

function milestone(id: string, startDate: string, endDate = startDate): DatedMilestone {
  return { id, title: id, startDate, endDate, category: 'PLANEJAMENTO' };
}

describe('Marcos datados', () => {
  it('ordena, classifica e filtra por mês/ano incluindo períodos que cruzam o ano', () => {
    const trip = milestone('viagem', '2026-12-28', '2027-02-03');
    const exam = milestone('prova', '2027-03-15');
    const old = milestone('antigo', '2025-03-01');
    const all = [exam, trip, old];

    assert.deepEqual(sortMilestones(all).map((m) => m.id), ['antigo', 'viagem', 'prova']);
    assert.equal(getMilestonePhase(old, TODAY), 'past');
    assert.equal(getMilestonePhase(trip, TODAY), 'ongoing');
    assert.equal(getMilestonePhase(exam, TODAY), 'upcoming');

    const ids = (year: string | null, month: '01' | '03' | null) =>
      all.filter((m) => matchesMilestoneFilter(m, { year, month })).map((m) => m.id);
    assert.deepEqual(ids('2027', null), ['prova', 'viagem']);
    assert.deepEqual(ids('2027', '01'), ['viagem']);
    assert.deepEqual(ids(null, '03'), ['prova', 'antigo']);
    assert.deepEqual(ids(null, null), ['prova', 'viagem', 'antigo']);
    assert.deepEqual(getMilestoneYears(all, TODAY), ['2025', '2026', '2027']);
  });

  it('trata como encerrado o que passou, foi concluído ou cancelado', () => {
    const exam = milestone('prova', '2027-03-15');
    assert.equal(getMilestoneStatus(exam), 'pending');
    assert.equal(isMilestoneClosed(exam, TODAY), false);
    assert.equal(isMilestoneClosed({ ...exam, status: 'in_progress' }, TODAY), false);
    assert.equal(isMilestoneClosed({ ...exam, status: 'completed' }, TODAY), true);
    assert.equal(isMilestoneClosed({ ...exam, status: 'canceled' }, TODAY), true);
    const old = milestone('antigo', '2025-03-01');
    assert.equal(isMilestoneClosed({ ...old, status: 'in_progress' }, TODAY), true);
  });

  it('alterna entre pendente e concluído com um clique', () => {
    const done = toggleMilestoneCompleted(milestone('prova', '2027-03-15'));
    assert.equal(done.status, 'completed');
    assert.equal(toggleMilestoneCompleted(done).status, 'pending');
    assert.equal(toggleMilestoneCompleted({ ...done, status: 'in_progress' }).status, 'completed');
  });

  it('valida o status na API sem sobrescrevê-lo quando omitido', () => {
    const base = { id: UUID, title: 'Prova', startDate: '2027-03-15', category: 'ESTUDOS' };
    for (const status of ['pending', 'in_progress', 'completed', 'canceled']) {
      const res = validateDatedMilestonePatch({ ...base, status });
      assert.ok(res.ok && res.data.updates.status === status);
    }
    assert.equal(validateDatedMilestoneCreate({ ...base, status: 'done' }).ok, false);
    assert.equal(validateDatedMilestoneCreate({ ...base, status: null }).ok, false);
    const omitted = validateDatedMilestonePatch(base);
    assert.ok(omitted.ok && omitted.data.updates.status === undefined);
  });

  it('preserva o status na migração e usa pendente em backups antigos', () => {
    const plan = planBackupMigration(
      buildJsonBackup({
        financeData: createEmptyFinanceYearData(2026),
        routineData: {
          ...createEmptyRoutineWeekData(),
          datedMilestones: [
            { ...milestone('feito', '2027-03-15'), status: 'completed' },
            milestone('legado', '2027-04-15'),
          ],
        },
      }),
      UUID,
    );
    assert.deepEqual(plan.datedMilestones.map((m) => m.status), ['completed', 'pending']);
  });

  it('tolera banco sem a tabela ou sem a coluna status, mas não outros erros', async () => {
    const fail = (code: string) => Promise.reject(Object.assign(new Error(code), { cause: { code } }));
    assert.deepEqual(await withOutdatedSchemaFallback(fail('42P01'), []), []);
    assert.deepEqual(await withOutdatedSchemaFallback(fail('42703'), []), []);
    await assert.rejects(withOutdatedSchemaFallback(fail('23505'), []));
  });

  it('valida datas e período na API', () => {
    const base = { title: 'Prova', startDate: '2027-03-15', category: 'ESTUDOS' };
    const ok = validateDatedMilestoneCreate(base);
    assert.ok(ok.ok && ok.data.endDate === '2027-03-15');
    assert.equal(validateDatedMilestoneCreate({ ...base, startDate: '15/03/2027' }).ok, false);
    assert.equal(validateDatedMilestoneCreate({ ...base, startDate: '2027-02-30' }).ok, false);
    assert.equal(validateDatedMilestoneCreate({ ...base, endDate: '2027-03-14' }).ok, false);
    assert.equal(validateDatedMilestonePatch({ ...base, id: UUID }).ok, true);
    assert.equal(validateDatedMilestonePatch({ ...base, id: 'x' }).ok, false);
  });

  it('não entra no histórico semanal e sobrevive a backup e migração', () => {
    const routineData = {
      ...createEmptyRoutineWeekData(),
      datedMilestones: [milestone('prova', '2027-03-15')],
    };
    const snapshot = upsertWeekSnapshot(routineData, '2026-12-28').weekHistory?.['2026-12-28'];
    assert.ok(snapshot && !('datedMilestones' in snapshot));

    const financeData = createEmptyFinanceYearData(2026);
    const backup = buildJsonBackup({ financeData, routineData });
    const legacy = { ...createEmptyRoutineWeekData(), datedMilestones: undefined };
    const merged = mergeBackupData({ financeData, routineData: legacy }, backup);
    assert.equal(merged.routineData.datedMilestones?.length, 1);
    assert.equal(planBackupMigration(backup, UUID).datedMilestones[0].startDate, '2027-03-15');
  });
});

describe('Datas explícitas em texto', () => {
  const dates = (text: string) => extractExplicitDates(text, TODAY).dates;

  it('reconhece formatos comuns e usa a próxima ocorrência quando falta o ano', () => {
    assert.deepEqual(dates('prova 15/03 às 9h'), ['2027-03-15']);
    assert.deepEqual(dates('entrega em 2027-05-02'), ['2027-05-02']);
    assert.deepEqual(dates('prova dia 5 de março de 2028'), ['2028-03-05']);
    assert.deepEqual(dates('exam on March 15, 2027'), ['2027-03-15']);
    assert.deepEqual(dates('reunião amanhã'), ['2027-01-01']);
    assert.deepEqual(dates('reunião depois de amanhã'), ['2027-01-02']);
    assert.deepEqual(dates('suporte 24/7, meta 80%'), []);
    assert.deepEqual(dates('academia toda segunda às 7h'), []);
  });

  it('distingue período de duas datas soltas', () => {
    const range = (text: string) => {
      const found = extractExplicitDates(text, TODAY);
      return found.isRange ? toDateRange(found) : null;
    };
    assert.deepEqual(range('viagem de 10 a 15 de março'), { start: '2027-03-10', end: '2027-03-15' });
    assert.deepEqual(range('férias de 28/12/2027 a 03/01'), { start: '2027-12-28', end: '2028-01-03' });
    assert.deepEqual(range('curso entre 01/02 e 05/02'), { start: '2027-02-01', end: '2027-02-05' });
    assert.equal(range('prova 10/03 e consulta 12/04'), null);
  });

  it('reconhece recorrência', () => {
    assert.equal(mentionsRecurrence('Toda terça às 19h'), true);
    assert.equal(mentionsRecurrence('prova dia 15/03'), false);
  });
});

describe('Assistente: bloco recorrente x marco datado', () => {
  const block = {
    type: 'create_schedule_block',
    day: 'SEG',
    startTime: '09:00',
    durationSlots: 2,
    title: 'Prova AWS',
    category: 'ESTUDOS',
  };
  const parse = (action: Record<string, unknown>, userMessage: string) =>
    parseAssistantChatResponse(
      { reply: 'ok', actions: [{ title: 'Bloco na segunda', action }] },
      { todayIso: TODAY, userMessage },
    );

  it('declara a regra e os dois tipos no system prompt', () => {
    assert.match(CHAT_SYSTEM_PROMPT, /NUNCA salve eventos com data futura em um bloco recorrente/);
    assert.match(CHAT_SYSTEM_PROMPT, /create_schedule_block/);
    assert.match(CHAT_SYSTEM_PROMPT, /create_dated_milestone/);
  });

  it('aceita marco válido e rejeita marco sem data exata', () => {
    const valid = parse(
      { type: 'create_dated_milestone', title: 'Prova', startDate: '2027-03-15' },
      'prova 15/03',
    );
    const [first] = valid.actions;
    assert.ok(first.action.type === 'create_dated_milestone');
    assert.equal(first.action.endDate, '2027-03-15');
    const invalid = parse(
      { type: 'create_dated_milestone', title: 'Prova', startDate: 'março' },
      'prova em março',
    );
    assert.equal(invalid.actions.length, 0);
    assert.equal(invalid.rejectedActions, 1);
  });

  it('converte em marco o bloco que o modelo criou para uma data específica', () => {
    for (const res of [
      parse(block, 'marca a prova AWS dia 15/03 às 9h'),
      parse({ ...block, date: '2027-03-15' }, 'marca a prova'),
      parse({ ...block, title: 'Prova AWS 15/03' }, 'marca a prova'),
    ]) {
      const [{ action, title }] = res.actions;
      assert.ok(action.type === 'create_dated_milestone');
      assert.equal(action.startDate, '2027-03-15');
      assert.equal(action.notes, 'Horário: 09:00');
      assert.match(title, /^Marco:/);
    }
  });

  it('mantém blocos realmente recorrentes', () => {
    for (const message of ['academia seg às 9h', 'toda segunda às 9h a partir de 10/02']) {
      assert.equal(parse(block, message).actions[0].action.type, 'create_schedule_block');
    }
  });

  it('rejeita bloco ambíguo e não duplica o marco já proposto', () => {
    const ambiguous = parse(block, 'prova 10/03 e consulta 12/04');
    assert.equal(ambiguous.actions.length, 0);
    assert.match(ambiguous.insights[0], /mais de uma data/);

    const both = parseAssistantChatResponse(
      {
        reply: 'ok',
        actions: [
          { type: 'create_dated_milestone', title: 'Prova AWS', startDate: '2027-03-15' },
          block,
        ],
      },
      { todayIso: TODAY, userMessage: 'prova AWS 15/03' },
    );
    assert.equal(both.actions.length, 1);
  });

  it('expõe próximos marcos no contexto e cria marco no motor local', () => {
    const ctx = buildCompactChatContext({
      finance: createEmptyFinanceYearData(2026),
      routine: {
        ...createEmptyRoutineWeekData(),
        datedMilestones: [milestone('antigo', '2026-01-01'), milestone('prova', '2027-01-10'), { ...milestone('feito', '2027-01-05'), status: 'completed' }],
      },
      performancePrefs: DEFAULT_PERFORMANCE_PREFS,
      selectedMonthKey: '2026-12',
      todayIso: TODAY,
    });
    assert.deepEqual(ctx.routine.upcomingMilestones?.map((m) => [m.id, m.daysUntilStart]), [
      ['prova', 10],
    ]);

    const local = buildLocalChatFallback('Agende prova de inglês no dia 15/03', ctx);
    const { action } = local.actions[0];
    assert.ok(action.type === 'create_dated_milestone');
    assert.equal(action.title, 'Prova de inglês');
    assert.equal(action.startDate, '2027-03-15');
    assert.equal(buildPostActionMetadata([action]).links[0].href, '/routine/milestones');
  });
});
