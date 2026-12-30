import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  encodeCostCenterNote,
  extractCostCenter,
  stripCostCenterTag,
} from './costCenters';
import {
  encodeCustomPaymentNote,
  extractCustomPaymentName,
} from './paymentMethods';
import {
  canManageWorkspaceTeam,
  formatTaxDocument,
  isValidInviteEmail,
  normalizeTaxDocument,
  slugifyWorkspaceName,
} from './workspaces';

describe('Multi-Workspace helpers (CPF / CNPJ)', () => {
  it('normalizes and formats CNPJ/CPF and rejects invalid lengths', () => {
    assert.equal(normalizeTaxDocument('12.345.678/0001-99'), '12345678000199');
    assert.equal(formatTaxDocument('12345678000199'), '12.345.678/0001-99');
    assert.equal(normalizeTaxDocument('123.456.789-01'), '12345678901');
    assert.equal(formatTaxDocument('12345678901'), '123.456.789-01');
    assert.equal(normalizeTaxDocument('12345'), null);
    assert.equal(normalizeTaxDocument(''), null);
  });

  it('builds safe URL slugs, validates invite emails, and checks team permissions', () => {
    assert.equal(slugifyWorkspaceName('Estúdio Horizonte & Cia', 'ab12'), 'estudio-horizonte-cia-ab12');
    assert.equal(isValidInviteEmail('ana@empresa.com.br'), true);
    assert.equal(isValidInviteEmail('invalido'), false);
    assert.equal(canManageWorkspaceTeam('owner'), true);
    assert.equal(canManageWorkspaceTeam('admin'), true);
    assert.equal(canManageWorkspaceTeam('member'), false);
  });

  it('encodes and extracts cost centers cleanly alongside custom payment method tags', () => {
    const pmNote = encodeCustomPaymentNote('Nubank PJ', 'Nota fiscal 42');
    const combined = encodeCostCenterNote('Projeto Alpha', pmNote);
    assert.equal(extractCustomPaymentName(combined), 'Nubank PJ');
    assert.equal(extractCostCenter(combined), 'Projeto Alpha');

    const updated = encodeCostCenterNote('Marketing', combined);
    assert.equal(extractCustomPaymentName(updated), 'Nubank PJ');
    assert.equal(extractCostCenter(updated), 'Marketing');

    const cleared = encodeCostCenterNote('', updated);
    assert.equal(extractCustomPaymentName(cleared), 'Nubank PJ');
    assert.equal(extractCostCenter(cleared), null);
    assert.equal(stripCostCenterTag('[CC:Comercial] Almoço cliente'), 'Almoço cliente');
  });
});
