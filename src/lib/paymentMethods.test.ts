import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPaymentMethodOptions,
  encodeCustomPaymentNote,
  extractCustomPaymentName,
  formatPaymentMethodDisplay,
  resolvePaymentMethodSelection,
  stripCustomPaymentTag,
} from './paymentMethods';
import { parseQuickAddInput } from './quickAddParser';
import type { CustomPaymentMethod } from '../types/performance';

describe('Custom payment methods helpers', () => {
  const customs: CustomPaymentMethod[] = [
    { id: 'pm-1', name: 'Nubank Ultravioleta', category: 'Crédito' },
    { id: 'pm-2', name: 'Alelo Refeição', category: 'VR' },
  ];

  it('builds select options and resolves custom selections back to base DB category', () => {
    const opts = buildPaymentMethodOptions(customs);
    assert.ok(opts.some((o) => o.value === 'std:Pix' && o.category === 'Pix'));
    assert.ok(
      opts.some(
        (o) =>
          o.value === 'custom:pm-1' &&
          o.category === 'Crédito' &&
          o.customName === 'Nubank Ultravioleta',
      ),
    );

    const resolved = resolvePaymentMethodSelection('custom:pm-1', customs);
    assert.equal(resolved.paymentMethod, 'Crédito');
    assert.equal(resolved.customName, 'Nubank Ultravioleta');
  });

  it('encodes and extracts custom payment labels inside transaction notes safely', () => {
    const encoded = encodeCustomPaymentNote('Nubank Ultravioleta', 'Parcela 1/3');
    assert.equal(encoded, '[PM:Nubank Ultravioleta] Parcela 1/3');
    assert.equal(extractCustomPaymentName(encoded), 'Nubank Ultravioleta');
    assert.equal(stripCustomPaymentTag(encoded), 'Parcela 1/3');
    assert.equal(formatPaymentMethodDisplay('Crédito', encoded), 'Nubank Ultravioleta');
    assert.equal(formatPaymentMethodDisplay('Pix', undefined), 'Pix');
  });

  it('detects custom payment methods in Smart Quick Add and cleans description', () => {
    const suggestion = parseQuickAddInput(
      'Jantar 85 Nubank Ultravioleta',
      [],
      [],
      customs,
    );
    assert.ok(suggestion && suggestion.kind === 'EXPENSE');
    if (suggestion && suggestion.kind === 'EXPENSE') {
      assert.equal(suggestion.description, 'Jantar');
      assert.equal(suggestion.amount, 85);
      assert.equal(suggestion.paymentMethod, 'Crédito');
      assert.equal(suggestion.customPaymentMethodName, 'Nubank Ultravioleta');
    }
  });
});
