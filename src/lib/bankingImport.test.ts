import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  markDuplicateBankTransactions,
  ofxBankSyncAdapter,
  parseCsvStatement,
  parseOfxStatement,
} from './providers/banking';
import type { MonthlyFinanceRecord } from '../types/finance';

const NUBANK_CSV_SAMPLE = `Data,Valor,Identificador,Descrição
05/12/2026,-42.50,nu-001,"iFood *Restaurante Paulista"
10/12/2026,4800.00,nu-002,Transferência recebida pelo Pix - Salário Empresa
12/12/2026,-19.90,nu-003,Uber *Trip
`;

const SICOOB_SEMICOLON_CSV_SAMPLE = `Extrato Conta Corrente
Cooperativa;756
Data;Histórico;Débito;Crédito
02/12/2026;Aluguel Apartamento;R$ 1.850,00;
08/12/2026;Pix Recebido Cliente Alpha;;R$ 2.300,50
15/12/2026;Farmácia Droga Raia;R$ 74,90;
`;

const ITAU_CREDIT_OFX_SAMPLE = `
OFXHEADER:100
<OFX>
  <CREDITCARDMSGSRSV1>
    <CCSTMTTRNRS>
      <CCSTMTRS>
        <CURDEF>BRL
        <CCACCTFROM>
          <ACCTID>4532-XXXX-9911
        </CCACCTFROM>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261204100000[-3:BRT]
            <TRNAMT>-129.90
            <FITID>CC-100
            <MEMO>NETFLIX.COM ASSINATURA
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261209120000[-3:BRT]
            <TRNAMT>50.00
            <FITID>CC-101
            <MEMO>ESTORNO COMPRA
          </STMTTRN>
        </BANKTRANLIST>
      </CCSTMTRS>
    </CCSTMTTRNRS>
  </CREDITCARDMSGSRSV1>
</OFX>
`;

describe('Bank statement parser (OFX & CSV) and deduplication', () => {
  it('parses Nubank-style comma CSV statements with credits and debits', async () => {
    const res = await ofxBankSyncAdapter.importStatement({
      content: NUBANK_CSV_SAMPLE,
      fileName: 'nubank-dezembro.csv',
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.transactions.length, 3);
      assert.equal(res.transactions[0].date, '2026-12-05');
      assert.equal(res.transactions[0].direction, 'DEBIT');
      assert.equal(res.transactions[0].amount, 42.5);
      assert.equal(res.transactions[0].description, 'iFood *Restaurante Paulista');

      assert.equal(res.transactions[1].direction, 'CREDIT');
      assert.equal(res.transactions[1].amount, 4800);
      assert.equal(res.transactions[2].direction, 'DEBIT');
      assert.equal(res.transactions[2].amount, 19.9);
    }
  });

  it('parses Sicoob/Itaú semicolon CSV with metadata preamble, pt-BR currency, and split Debit/Credit columns', () => {
    const res = parseCsvStatement(SICOOB_SEMICOLON_CSV_SAMPLE);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.transactions.length, 3);
      assert.equal(res.transactions[0].direction, 'DEBIT');
      assert.equal(res.transactions[0].amount, 1850);
      assert.equal(res.transactions[1].direction, 'CREDIT');
      assert.equal(res.transactions[1].amount, 2300.5);
      assert.equal(res.transactions[2].direction, 'DEBIT');
      assert.equal(res.transactions[2].amount, 74.9);
    }
  });

  it('parses OFX credit card statements and identifies accountType CREDIT_CARD', () => {
    const res = parseOfxStatement(ITAU_CREDIT_OFX_SAMPLE);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.accountType, 'CREDIT_CARD');
      assert.equal(res.transactions.length, 2);
      assert.equal(res.transactions[0].direction, 'DEBIT');
      assert.equal(res.transactions[0].amount, 129.9);
      assert.equal(res.transactions[1].direction, 'CREDIT');
      assert.equal(res.transactions[1].amount, 50);
    }
  });

  it('flags duplicate transactions against existing month records by date + amount + description', () => {
    const parsed = parseCsvStatement(NUBANK_CSV_SAMPLE);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const existingDec: MonthlyFinanceRecord = {
      monthKey: '2026-12',
      year: 2026,
      month: 12,
      label: 'Dezembro 2026',
      incomes: [],
      expenses: [
        {
          id: 'exp-1',
          monthKey: '2026-12',
          description: 'iFood *Restaurante Paulista',
          category: 'Alimentação',
          amount: 42.5,
          dueDate: '2026-12-05',
          paymentMethod: 'Débito',
          status: 'PAGO',
          isPlanned: false,
          isFixed: false,
        },
      ],
    };

    const deduped = markDuplicateBankTransactions(parsed.transactions, {
      '2026-12': existingDec,
    });
    assert.equal(deduped[0].isDuplicate, true);
    assert.equal(deduped[0].inferredCategory, 'Alimentação');
    assert.equal(deduped[1].isDuplicate, false);
    assert.equal(deduped[1].inferredCategory, 'Salário');
    assert.equal(deduped[2].isDuplicate, false);
    assert.equal(deduped[2].inferredCategory, 'Transporte');
  });
});
