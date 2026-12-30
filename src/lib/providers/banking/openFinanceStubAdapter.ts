import type {
  BankConnection,
  BankStatementImportInput,
  BankStatementImportResult,
  BankSyncParams,
  BankSyncProvider,
  BankSyncResult,
} from './types';

export const SUPPORTED_OPEN_FINANCE_INSTITUTIONS = [
  { id: 'nubank', name: 'Nubank' },
  { id: 'sicoob', name: 'Sicoob' },
  { id: 'itau', name: 'Itaú' },
  { id: 'inter', name: 'Banco Inter' },
  { id: 'bradesco', name: 'Bradesco' },
  { id: 'bb', name: 'Banco do Brasil' },
  { id: 'santander', name: 'Santander' },
  { id: 'btg', name: 'BTG Pactual' },
] as const;

/**
 * Adaptador de ponte preparado para agregadores Open Finance Brasil (ex.: Pluggy / Belvo).
 * Enquanto as credenciais OPEN_FINANCE_* não estiverem configuradas, retorna respostas
 * explícitas de `not_configured` sem expor ou fabricar dados bancários fictícios.
 */
export class OpenFinanceStubAdapter implements BankSyncProvider {
  readonly id = 'open-finance' as const;

  isConfigured(env: Record<string, string | undefined> = process.env): boolean {
    return Boolean(
      env.OPEN_FINANCE_CLIENT_ID?.trim() &&
        env.OPEN_FINANCE_CLIENT_SECRET?.trim() &&
        env.OPEN_FINANCE_BASE_URL?.trim(),
    );
  }

  async listConnections(_userId: string): Promise<BankConnection[]> {
    void _userId;
    if (!this.isConfigured()) {
      return [];
    }
    return [];
  }

  async syncTransactions(params: BankSyncParams): Promise<BankSyncResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        provider: this.id,
        code: 'not_configured',
        message:
          'Integração Open Finance (Nubank, Sicoob e outros bancos) ainda não foi ativada neste ambiente. Configure OPEN_FINANCE_CLIENT_ID, OPEN_FINANCE_CLIENT_SECRET e OPEN_FINANCE_BASE_URL.',
      };
    }

    return {
      ok: false,
      provider: this.id,
      code: 'not_configured',
      message: `Sincronização automática para conexão ${params.connectionId} aguardando ativação do agregador Open Finance.`,
    };
  }

  async importStatement(
    _input: BankStatementImportInput,
  ): Promise<BankStatementImportResult> {
    void _input;
    return {
      ok: false,
      provider: this.id,
      code: 'not_configured',
      message:
        'Para importação manual de arquivos .ofx/.qfx, utilize o adaptador BANK_SYNC_PROVIDER=ofx.',
    };
  }
}

export const openFinanceStubAdapter = new OpenFinanceStubAdapter();
