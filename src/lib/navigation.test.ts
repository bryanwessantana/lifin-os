import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAIN_NAV, isActivePath } from '../components/navigation';
import { t } from './i18n';

describe('Navegação principal', () => {
  it('mostra as telas de rotina em sequência, antes de Performance', () => {
    const routine = MAIN_NAV.filter((item) => item.group === 'routine').map((item) => item.href);
    assert.deepEqual(routine, [
      '/routine',
      '/routine/schedule',
      '/routine/milestones',
      '/routine/workouts',
      '/routine/studies',
      '/performance',
    ]);
    assert.equal(t('pt-BR', 'nav.milestones'), 'Marcos & Prazos');
    assert.equal(t('en', 'nav.milestones'), 'Milestones & Deadlines');
    assert.equal(t('pt-BR', 'nav.workouts'), 'Treinos');
    assert.equal(t('en', 'nav.studies'), 'Studies');
  });

  it('destaca um único item em cada tela de rotina', () => {
    for (const [path, expected] of [
      ['/routine', '/routine'],
      ['/routine/workouts', '/routine/workouts'],
      ['/routine/studies', '/routine/studies'],
      ['/routine/schedule', '/routine/schedule'],
      ['/routine/milestones', '/routine/milestones'],
    ]) {
      const active = MAIN_NAV.filter((item) => isActivePath(path, item.href));
      assert.deepEqual(active.map((item) => item.href), [expected]);
    }
  });
});
