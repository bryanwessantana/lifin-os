import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAIN_NAV, isActivePath } from '../components/navigation';
import { t } from './i18n';

describe('Navegação principal', () => {
  it('mostra Marcos & Prazos logo após a Grade Horária, no grupo de rotina', () => {
    const routine = MAIN_NAV.filter((item) => item.group === 'routine').map((item) => item.href);
    assert.deepEqual(routine, [
      '/routine',
      '/routine/schedule',
      '/routine/milestones',
      '/performance',
    ]);
    assert.equal(t('pt-BR', 'nav.milestones'), 'Marcos & Prazos');
    assert.equal(t('en', 'nav.milestones'), 'Milestones & Deadlines');
  });

  it('destaca um único item em cada tela de rotina', () => {
    for (const [path, expected] of [
      ['/routine', '/routine'],
      ['/routine/plans', '/routine'],
      ['/routine/schedule', '/routine/schedule'],
      ['/routine/milestones', '/routine/milestones'],
    ]) {
      const active = MAIN_NAV.filter((item) => isActivePath(path, item.href));
      assert.deepEqual(active.map((item) => item.href), [expected]);
    }
  });
});
