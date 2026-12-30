import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getBankSyncProvider,
  ofxBankSyncAdapter,
  openFinanceStubAdapter,
  resolveBankSyncProviderId,
} from './providers/banking';
import {
  getBillingProvider,
  resolveBillingProviderId,
  stripeBillingAdapter,
} from './providers/billing';
import {
  buildMicrosoftGraphMailPayload,
  buildRawGmailMessage,
  consoleEmailAdapter,
  getEmailProvider,
  gmailEmailAdapter,
  microsoftGraphEmailAdapter,
  resolveEmailProviderId,
} from './providers/email';

describe('Ports & Adapters — Billing', () => {
  it('resolves billing provider from env and defaults to stripe', () => {
    assert.equal(resolveBillingProviderId({}), 'stripe');
    assert.equal(resolveBillingProviderId({ BILLING_PROVIDER: 'stripe' }), 'stripe');
    const provider = getBillingProvider(undefined, {});
    assert.equal(provider.id, 'stripe');
    assert.equal(provider, stripeBillingAdapter);
    assert.equal(typeof provider.createCheckoutSession, 'function');
    assert.equal(typeof provider.createPortalSession, 'function');
    assert.equal(typeof provider.parseWebhookEvent, 'function');
  });
});

describe('Ports & Adapters — Email', () => {
  it('selects microsoft-graph, gmail, or console fallback via EMAIL_PROVIDER', () => {
    assert.equal(resolveEmailProviderId({}), 'console');
    assert.equal(resolveEmailProviderId({ EMAIL_PROVIDER: 'microsoft-graph' }), 'microsoft-graph');
    assert.equal(resolveEmailProviderId({ EMAIL_PROVIDER: 'gmail' }), 'gmail');

    assert.equal(getEmailProvider(undefined, {}), consoleEmailAdapter);
    assert.equal(
      getEmailProvider(undefined, { EMAIL_PROVIDER: 'microsoft-graph' }),
      microsoftGraphEmailAdapter,
    );
    assert.equal(getEmailProvider(undefined, { EMAIL_PROVIDER: 'gmail' }), gmailEmailAdapter);
  });

  it('sends via console adapter safely and validates invalid inputs', async () => {
    const ok = await consoleEmailAdapter.sendEmail({
      to: 'usuario@lifinos.app',
      subject: 'Bem-vindo ao LiFin OS',
      text: 'Sua conta foi ativada com sucesso.',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.provider, 'console');
      assert.ok(ok.messageId.startsWith('console-'));
    }

    const bad = await consoleEmailAdapter.sendEmail({
      to: 'invalido',
      subject: '',
      text: '',
    });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.code, 'invalid_input');
  });

  it('builds Microsoft Graph sendMail payload and RFC 2822 Gmail MIME payload', () => {
    const graphPayload = buildMicrosoftGraphMailPayload({
      to: ['ana@empresa.com.br'],
      subject: 'Relatório mensal',
      html: '<p>Resumo pronto</p>',
      replyTo: 'suporte@lifinos.app',
    });
    assert.equal(graphPayload.message.body.contentType, 'HTML');
    assert.equal(graphPayload.message.toRecipients[0].emailAddress.address, 'ana@empresa.com.br');
    assert.equal(graphPayload.message.replyTo?.[0].emailAddress.address, 'suporte@lifinos.app');

    const rawMime = buildRawGmailMessage({
      to: 'ana@empresa.com.br',
      subject: 'Resumo de Finanças',
      text: 'Texto simples',
      html: '<p>Texto HTML</p>',
    });
    assert.ok(rawMime.includes('To: ana@empresa.com.br'));
    assert.ok(rawMime.includes('=?UTF-8?B?'));
    assert.ok(rawMime.includes('Content-Type: multipart/alternative'));
    assert.ok(rawMime.includes('<p>Texto HTML</p>'));
  });
});

describe('Ports & Adapters — Banking', () => {
  const SAMPLE_OFX = `
OFXHEADER:100
DATA:OFXSGML
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <CURDEF>BRL
        <BANKACCTFROM>
          <BANKID>0260
          <ACCTID>123456-7
          <ACCTTYPE>CHECKING
        </BANKACCTFROM>
        <BANKTRANLIST>
          <DTSTART>20261201000000[-3:BRT]
          <DTEND>20261230235959[-3:BRT]
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261205120000[-3:BRT]
            <TRNAMT>-89.90
            <FITID>TX-001
            <NAME>Supermercado Central
            <MEMO>Compra débito
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261210090000[-3:BRT]
            <TRNAMT>4500.00
            <FITID>TX-002
            <NAME>Salário Mensal
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261205120000[-3:BRT]
            <TRNAMT>-89.90
            <FITID>TX-001
            <NAME>Duplicada ignorada
          </STMTTRN>
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>
`;

  it('selects bank sync provider via BANK_SYNC_PROVIDER', () => {
    assert.equal(resolveBankSyncProviderId({}), 'ofx');
    assert.equal(resolveBankSyncProviderId({ BANK_SYNC_PROVIDER: 'open-finance' }), 'open-finance');
    assert.equal(getBankSyncProvider(undefined, {}), ofxBankSyncAdapter);
    assert.equal(
      getBankSyncProvider(undefined, { BANK_SYNC_PROVIDER: 'open-finance' }),
      openFinanceStubAdapter,
    );
  });

  it('parses OFX statement transactions, normalizes dates/directions, and deduplicates FITID', async () => {
    const res = await ofxBankSyncAdapter.importStatement({
      content: SAMPLE_OFX,
      fileName: 'nubank-dezembro.ofx',
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.institutionId, '0260');
      assert.equal(res.accountId, '123456-7');
      assert.equal(res.accountType, 'CHECKING');
      assert.equal(res.currency, 'BRL');
      assert.equal(res.periodStart, '2026-12-01');
      assert.equal(res.periodEnd, '2026-12-30');
      assert.equal(res.transactions.length, 2);
      assert.equal(res.transactions[0].direction, 'DEBIT');
      assert.equal(res.transactions[0].amount, 89.9);
      assert.equal(res.transactions[0].date, '2026-12-05');
      assert.equal(res.transactions[1].direction, 'CREDIT');
      assert.equal(res.transactions[1].amount, 4500);
    }

    const invalid = await ofxBankSyncAdapter.importStatement({
      content: 'not an ofx file',
    });
    assert.equal(invalid.ok, false);
    if (!invalid.ok) assert.equal(invalid.code, 'invalid_statement');
  });

  it('keeps Open Finance stub safe when unconfigured', async () => {
    assert.equal(openFinanceStubAdapter.isConfigured({}), false);
    const conns = await openFinanceStubAdapter.listConnections('user-1');
    assert.deepEqual(conns, []);
    const syncRes = await openFinanceStubAdapter.syncTransactions({
      userId: 'user-1',
      connectionId: 'conn-1',
    });
    assert.equal(syncRes.ok, false);
    if (!syncRes.ok) assert.equal(syncRes.code, 'not_configured');
  });
});
