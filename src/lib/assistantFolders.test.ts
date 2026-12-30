import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildContextualQuickReplies,
  createChatFolder,
  organizeConversations,
  type ChatFolder,
} from './assistantFolders';

describe('Organização de conversas e ações rápidas do Assistente IA', () => {
  it('cria pastas deduplicadas e organiza fixadas, pastas e recentes em ordem decrescente', () => {
    const f1 = createChatFolder('  Finanças do Mês  ', [], '2026-12-30T10:00:00Z');
    assert.ok(f1);
    assert.equal(f1.name, 'Finanças do Mês');

    // Duplicata case-insensitive retorna a pasta existente
    const f1Dup = createChatFolder('finanças do mês', [f1]);
    assert.equal(f1Dup?.id, f1.id);

    // Nome vazio retorna null
    assert.equal(createChatFolder('   ', [f1]), null);

    const f2: ChatFolder = {
      id: 'fld-empresa',
      name: 'Empresa',
      createdAt: '2026-12-30T11:00:00Z',
    };

    const organized = organizeConversations(
      [
        {
          id: 'c1',
          title: 'Mais antiga',
          updatedAt: '2026-12-28T10:00:00Z',
        },
        {
          id: 'c2',
          title: 'Fixada e na pasta',
          updatedAt: '2026-12-29T10:00:00Z',
          pinned: true,
          folderId: f1.id,
        },
        {
          id: 'c3',
          title: 'Recente solta',
          updatedAt: '2026-12-30T12:00:00Z',
        },
        {
          id: 'c4',
          title: 'Na pasta empresa',
          updatedAt: '2026-12-30T11:00:00Z',
          folderId: f2.id,
        },
        {
          id: 'c5',
          title: 'Pasta removida',
          updatedAt: '2026-12-29T15:00:00Z',
          folderId: 'fld-inexistente',
        },
      ],
      [f1, f2],
    );

    assert.deepEqual(
      organized.pinned.map((c) => c.id),
      ['c2'],
    );
    assert.deepEqual(
      organized.byFolder[f1.id].map((c) => c.id),
      ['c2'],
    );
    assert.deepEqual(
      organized.byFolder[f2.id].map((c) => c.id),
      ['c4'],
    );
    assert.deepEqual(
      organized.recent.map((c) => c.id),
      ['c3', 'c5', 'c1'],
    );
  });

  it('gera sugestões contextuais pós-resposta em PT-BR e EN-US', () => {
    const finPt = buildContextualQuickReplies('Seus gastos com cartão subiram este mês.', false);
    assert.equal(finPt.length, 3);
    assert.equal(finPt[0].label, 'Onde cortar gastos');

    const finEn = buildContextualQuickReplies('Your budget expenses rose this month.', true);
    assert.equal(finEn.length, 3);
    assert.equal(finEn[0].label, 'Where to cut costs');
  });
});
