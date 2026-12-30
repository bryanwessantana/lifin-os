export type BankSyncProviderId = 'ofx' | 'open-finance';

export type BankAccountType =
  | 'CHECKING'
  | 'SAVINGS'
  | 'CREDIT_CARD'
  | 'INVESTMENT'
  | 'OTHER';

export interface BankConnection {
  id: string;
  provider: BankSyncProviderId;
  institutionId: string;
  institutionName: string;
  accountLabel: string;
  accountMask?: string;
  accountType: BankAccountType;
  currency: string;
  status: 'connected' | 'pending' | 'error' | 'disconnected';
  lastSyncedAt: string | null;
}

export interface BankTransaction {
  externalId: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // valor absoluto positivo em BRL/moeda da conta
  direction: 'CREDIT' | 'DEBIT';
  currency: string;
  memo?: string;
  rawType?: string;
  accountId?: string;
}

export interface BankSyncParams {
  userId: string;
  connectionId: string;
  fromDate?: string;
  toDate?: string;
}

export type BankSyncResult =
  | {
      ok: true;
      provider: BankSyncProviderId;
      connectionId: string;
      transactions: BankTransaction[];
      syncedAt: string;
    }
  | {
      ok: false;
      provider: BankSyncProviderId;
      code: 'not_configured' | 'not_supported' | 'upstream_error';
      message: string;
    };

export interface BankStatementImportInput {
  content: string;
  fileName?: string;
  format?: 'ofx' | 'qfx' | 'csv';
}

export type BankStatementImportResult =
  | {
      ok: true;
      provider: BankSyncProviderId;
      institutionId?: string;
      accountId?: string;
      accountType?: BankAccountType;
      currency: string;
      periodStart?: string;
      periodEnd?: string;
      transactions: BankTransaction[];
      warnings: string[];
    }
  | {
      ok: false;
      provider: BankSyncProviderId;
      code: 'invalid_statement' | 'unsupported_format' | 'not_configured';
      message: string;
    };

export interface BankSyncProvider {
  readonly id: BankSyncProviderId;
  isConfigured(): boolean;
  listConnections(userId: string): Promise<BankConnection[]>;
  syncTransactions(params: BankSyncParams): Promise<BankSyncResult>;
  importStatement(input: BankStatementImportInput): Promise<BankStatementImportResult>;
}
