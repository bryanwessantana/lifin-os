import { ofxBankSyncAdapter } from './ofxAdapter';
import { openFinanceStubAdapter } from './openFinanceStubAdapter';
import type { BankSyncProvider, BankSyncProviderId } from './types';

export * from './types';
export {
  OfxBankSyncAdapter,
  buildBankTransactionFingerprint,
  inferCategoryFromBankTransaction,
  markDuplicateBankTransactions,
  ofxBankSyncAdapter,
  parseCsvStatement,
  parseOfxStatement,
  type DeduplicatedBankTransaction,
} from './ofxAdapter';
export {
  OpenFinanceStubAdapter,
  SUPPORTED_OPEN_FINANCE_INSTITUTIONS,
  openFinanceStubAdapter,
} from './openFinanceStubAdapter';

const ADAPTERS: Record<BankSyncProviderId, BankSyncProvider> = {
  ofx: ofxBankSyncAdapter,
  'open-finance': openFinanceStubAdapter,
};

export function resolveBankSyncProviderId(
  env: Record<string, string | undefined> = process.env,
): BankSyncProviderId {
  const raw = env.BANK_SYNC_PROVIDER?.trim().toLowerCase();
  if (raw === 'open-finance' || raw === 'openfinance' || raw === 'pluggy' || raw === 'belvo') {
    return 'open-finance';
  }
  return 'ofx';
}

export function getBankSyncProvider(
  overrideId?: BankSyncProviderId,
  env: Record<string, string | undefined> = process.env,
): BankSyncProvider {
  const id = overrideId ?? resolveBankSyncProviderId(env);
  return ADAPTERS[id] ?? ofxBankSyncAdapter;
}
