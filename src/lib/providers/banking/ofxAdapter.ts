import type {
  ExpenseCategory,
  IncomeCategory,
  MonthlyFinanceRecord,
} from '@/types/finance';
import type {
  BankAccountType,
  BankConnection,
  BankStatementImportInput,
  BankStatementImportResult,
  BankSyncParams,
  BankSyncProvider,
  BankSyncResult,
  BankTransaction,
} from './types';

function extractTagValue(block: string, tag: string): string | undefined {
  // Suporta tanto OFX 2.x (<TAG>valor</TAG>) quanto OFX 1.x SGML (<TAG>valor\n)
  const xmlRe = new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i');
  const xmlMatch = block.match(xmlRe);
  if (xmlMatch?.[1] !== undefined) {
    return xmlMatch[1].trim();
  }
  const sgmlRe = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
  const sgmlMatch = block.match(sgmlRe);
  return sgmlMatch?.[1]?.trim();
}

function parseOfxDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  const year = digits.slice(0, 4);
  const month = digits.slice(4, 6);
  const day = digits.slice(6, 8);
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${year}-${month}-${day}`;
}

function mapOfxAccountType(raw: string | undefined): BankAccountType {
  const upper = (raw ?? '').toUpperCase();
  if (upper.includes('CHECKING')) return 'CHECKING';
  if (upper.includes('SAVINGS')) return 'SAVINGS';
  if (upper.includes('CREDIT')) return 'CREDIT_CARD';
  if (upper.includes('INVEST')) return 'INVESTMENT';
  return 'OTHER';
}

function decodeOfxEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectCsvDelimiter(headerLine: string): ';' | ',' {
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return semicolons >= commas && semicolons > 0 ? ';' : ',';
}

function parseFlexibleDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/^["']|["']$/g, '').split(/\s+/)[0] ?? '';

  // YYYY-MM-DD ou YYYY/MM/DD
  const isoMatch = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY ou DD-MM-YYYY
  const brMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (brMatch) {
    const d = Number(brMatch[1]);
    const m = Number(brMatch[2]);
    const rawYear = Number(brMatch[3]);
    const y = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

function parseFlexibleAmount(raw: string | undefined): number | null {
  if (!raw) return null;
  let cleaned = raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/r\$/gi, '')
    .replace(/\s+/g, '');

  if (!cleaned) return null;

  let negative = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    negative = true;
    cleaned = cleaned.slice(1, -1);
  }
  if (cleaned.endsWith('-') || cleaned.toUpperCase().endsWith('D')) {
    negative = true;
    cleaned = cleaned.slice(0, -1);
  } else if (cleaned.endsWith('+') || cleaned.toUpperCase().endsWith('C')) {
    cleaned = cleaned.slice(0, -1);
  }
  if (cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }

  // Formato pt-BR com vírgula decimal (ex.: 1.250,40 ou 89,90)
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

/**
 * Parser puro de extratos OFX/QFX (SGML 1.x e XML 2.x) usado por bancos brasileiros
 * (Nubank, Sicoob, Itaú, Bradesco, Banco do Brasil, Inter, Santander, etc.).
 */
export function parseOfxStatement(rawContent: string): BankStatementImportResult {
  const content = rawContent?.trim();
  if (!content || !/<OFX>/i.test(content)) {
    return {
      ok: false,
      provider: 'ofx',
      code: 'invalid_statement',
      message: 'Arquivo OFX inválido: bloco <OFX> não encontrado.',
    };
  }

  const currency = (extractTagValue(content, 'CURDEF') || 'BRL').toUpperCase();
  const institutionId =
    extractTagValue(content, 'BANKID') ?? extractTagValue(content, 'FID');
  const accountId = extractTagValue(content, 'ACCTID');
  const isCreditCard = /<CCSTMTRS>/i.test(content) || /<CREDITCARDMSGSRSV1>/i.test(content);
  const accountType: BankAccountType = isCreditCard
    ? 'CREDIT_CARD'
    : mapOfxAccountType(extractTagValue(content, 'ACCTTYPE'));
  const periodStart = parseOfxDate(extractTagValue(content, 'DTSTART')) ?? undefined;
  const periodEnd = parseOfxDate(extractTagValue(content, 'DTEND')) ?? undefined;

  const blockRe = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>))/gi;
  const transactions: BankTransaction[] = [];
  const seenIds = new Set<string>();
  const warnings: string[] = [];

  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = blockRe.exec(content)) !== null) {
    index += 1;
    const block = match[1];
    const date = parseOfxDate(extractTagValue(block, 'DTPOSTED'));
    const rawAmount = extractTagValue(block, 'TRNAMT');
    const numericAmount = rawAmount ? Number(rawAmount.replace(',', '.')) : NaN;

    if (!date || !Number.isFinite(numericAmount) || numericAmount === 0) {
      warnings.push(`Transação #${index} ignorada por data ou valor inválido.`);
      continue;
    }

    const rawType = extractTagValue(block, 'TRNTYPE')?.toUpperCase();
    const fitId =
      extractTagValue(block, 'FITID') ||
      `ofx-${date}-${Math.abs(numericAmount).toFixed(2)}-${index}`;

    if (seenIds.has(fitId)) {
      continue;
    }
    seenIds.add(fitId);

    const name = decodeOfxEntities(extractTagValue(block, 'NAME') ?? '');
    const memo = decodeOfxEntities(extractTagValue(block, 'MEMO') ?? '');
    const description = name || memo || 'Movimentação bancária';

    const direction: 'CREDIT' | 'DEBIT' =
      numericAmount < 0
        ? 'DEBIT'
        : numericAmount > 0 || rawType === 'CREDIT' || rawType === 'DEP'
          ? 'CREDIT'
          : 'DEBIT';

    transactions.push({
      externalId: fitId,
      date,
      description,
      amount: Math.round(Math.abs(numericAmount) * 100) / 100,
      direction,
      currency,
      ...(memo && memo !== description ? { memo } : {}),
      ...(rawType ? { rawType } : {}),
      ...(accountId ? { accountId } : {}),
    });
  }

  return {
    ok: true,
    provider: 'ofx',
    institutionId,
    accountId,
    accountType,
    currency,
    periodStart,
    periodEnd,
    transactions,
    warnings,
  };
}

/**
 * Parser puro de extratos CSV bancários (Nubank, Sicoob, Itaú, Inter, Bradesco, BB).
 * Suporta delimitador `,` ou `;`, valores pt-BR (`-1.250,40`), datas `DD/MM/YYYY` ou `YYYY-MM-DD`
 * e layouts com coluna única `Valor` ou colunas separadas `Crédito` e `Débito`.
 */
export function parseCsvStatement(rawContent: string): BankStatementImportResult {
  const cleaned = rawContent?.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return {
      ok: false,
      provider: 'ofx',
      code: 'invalid_statement',
      message: 'Arquivo CSV vazio.',
    };
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      ok: false,
      provider: 'ofx',
      code: 'invalid_statement',
      message: 'Arquivo CSV precisa conter cabeçalho e ao menos uma linha de lançamento.',
    };
  }

  // Encontra a primeira linha de cabeçalho real (alguns bancos colocam metadados nas 2-3 primeiras linhas)
  let headerIdx = -1;
  let delimiter: ';' | ',' = ',';
  let headers: string[] = [];

  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const candidateDelim = detectCsvDelimiter(lines[i]);
    const cols = splitCsvLine(lines[i], candidateDelim).map(normalizeHeaderKey);
    const hasDate = cols.some((c) => c === 'data' || c.startsWith('data ') || c === 'date' || c === 'dt');
    const hasAmount = cols.some(
      (c) =>
        c === 'valor' ||
        c.startsWith('valor ') ||
        c === 'amount' ||
        c === 'credito' ||
        c === 'debito',
    );
    if (hasDate && hasAmount) {
      headerIdx = i;
      delimiter = candidateDelim;
      headers = cols;
      break;
    }
  }

  if (headerIdx === -1) {
    return {
      ok: false,
      provider: 'ofx',
      code: 'invalid_statement',
      message:
        'Não foi possível identificar as colunas de Data e Valor no CSV. Verifique se o extrato contém cabeçalho padrão.',
    };
  }

  const findCol = (matchers: Array<(h: string) => boolean>) =>
    headers.findIndex((h) => matchers.some((fn) => fn(h)));

  const dateCol = findCol([
    (h) => h === 'data' || h === 'date' || h === 'dt',
    (h) => h.startsWith('data '),
  ]);
  const descCol = findCol([
    (h) =>
      h === 'descricao' ||
      h === 'historico' ||
      h === 'title' ||
      h === 'titulo' ||
      h === 'estabelecimento' ||
      h === 'lancamento' ||
      h === 'memo' ||
      h === 'nome',
    (h) => h.includes('descri') || h.includes('histor') || h.includes('estabelec'),
  ]);
  const amountCol = findCol([
    (h) => h === 'valor' || h === 'amount' || h === 'quantia',
    (h) => h.startsWith('valor '),
  ]);
  const creditCol = findCol([(h) => h === 'credito' || h === 'entrada' || h.includes('credit')]);
  const debitCol = findCol([(h) => h === 'debito' || h === 'saida' || h.includes('debit')]);
  const typeCol = findCol([(h) => h === 'tipo' || h === 'natureza' || h === 'type']);
  const idCol = findCol([(h) => h === 'identificador' || h === 'fitid' || h === 'id' || h === 'documento']);

  const transactions: BankTransaction[] = [];
  const seenKeys = new Set<string>();
  const warnings: string[] = [];

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    const date = parseFlexibleDate(cells[dateCol]);
    if (!date) {
      warnings.push(`Linha ${i + 1} ignorada: data inválida.`);
      continue;
    }

    let signedAmount: number | null = null;
    if (amountCol >= 0) {
      signedAmount = parseFlexibleAmount(cells[amountCol]);
    } else {
      const creditVal = creditCol >= 0 ? parseFlexibleAmount(cells[creditCol]) : null;
      const debitVal = debitCol >= 0 ? parseFlexibleAmount(cells[debitCol]) : null;
      if (creditVal && creditVal !== 0) {
        signedAmount = Math.abs(creditVal);
      } else if (debitVal && debitVal !== 0) {
        signedAmount = -Math.abs(debitVal);
      }
    }

    if (signedAmount === null || signedAmount === 0) {
      warnings.push(`Linha ${i + 1} ignorada: valor ausente ou zero.`);
      continue;
    }

    const rawType = typeCol >= 0 ? (cells[typeCol] ?? '').trim().toUpperCase() : undefined;
    let direction: 'CREDIT' | 'DEBIT' = signedAmount >= 0 ? 'CREDIT' : 'DEBIT';
    if (rawType) {
      if (/^(D|DEB|DEBIT|SAIDA|SA[IÍ]DA)/.test(rawType)) {
        direction = 'DEBIT';
      } else if (/^(C|CRED|CREDIT|ENTRADA)/.test(rawType)) {
        direction = 'CREDIT';
      }
    }

    const rawDesc =
      descCol >= 0 ? (cells[descCol] ?? '').replace(/\s+/g, ' ').trim() : '';
    const description = rawDesc || 'Lançamento bancário';
    const amount = Math.round(Math.abs(signedAmount) * 100) / 100;
    const rawId = idCol >= 0 ? (cells[idCol] ?? '').trim() : '';
    const externalId =
      rawId || `csv-${date}-${amount.toFixed(2)}-${normalizeHeaderKey(description).slice(0, 24)}-${i}`;

    const dedupeKey = rawId
      ? `id:${rawId}`
      : `row:${date}:${amount.toFixed(2)}:${direction}:${normalizeHeaderKey(description)}`;
    if (seenKeys.has(dedupeKey)) {
      continue;
    }
    seenKeys.add(dedupeKey);

    transactions.push({
      externalId,
      date,
      description,
      amount,
      direction,
      currency: 'BRL',
      ...(rawType ? { rawType } : {}),
    });
  }

  if (transactions.length === 0) {
    return {
      ok: false,
      provider: 'ofx',
      code: 'invalid_statement',
      message: 'Nenhuma transação válida foi encontrada no arquivo CSV.',
    };
  }

  const dates = transactions.map((t) => t.date).sort();

  return {
    ok: true,
    provider: 'ofx',
    accountType: 'CHECKING',
    currency: 'BRL',
    periodStart: dates[0],
    periodEnd: dates[dates.length - 1],
    transactions,
    warnings,
  };
}

/**
 * Chave determinística de deduplicação por data + valor + descrição normalizada.
 */
export function buildBankTransactionFingerprint(
  date: string,
  amount: number,
  description: string,
): string {
  const normDesc = normalizeHeaderKey(description);
  const rounded = Math.round(Math.abs(amount) * 100) / 100;
  return `${date}|${rounded.toFixed(2)}|${normDesc}`;
}

export interface DeduplicatedBankTransaction extends BankTransaction {
  isDuplicate: boolean;
  inferredCategory: ExpenseCategory | IncomeCategory;
}

export function inferCategoryFromBankTransaction(
  tx: BankTransaction,
): ExpenseCategory | IncomeCategory {
  const lower = normalizeHeaderKey(`${tx.description} ${tx.memo ?? ''}`);
  if (tx.direction === 'CREDIT') {
    if (/(salario|folha|holerite|pagamento empresa)/.test(lower)) return 'Salário';
    if (/(reembolso|estorno|devolucao|cashback)/.test(lower)) return 'Reembolso';
    if (/(freela|consultoria|honorario|pix recebido)/.test(lower)) return 'Freelance';
    if (/(vale|beneficio|vr|vt)/.test(lower)) return 'Benefício';
    return 'Outros';
  }

  if (/(mercado|supermercado|ifood|restaurante|padaria|lanche|almoco|jantar|cafe|acougue)/.test(lower)) {
    return 'Alimentação';
  }
  if (/(uber|99|posto|combustivel|gasolina|estacionamento|pedagio|metro|onibus)/.test(lower)) {
    return 'Transporte';
  }
  if (/(aluguel|condominio|energia|luz|agua|saneamento|cpfl|enel|sabesp|gas)/.test(lower)) {
    return 'Moradia';
  }
  if (/(farmacia|drogaria|academia|smartfit|medico|clinica|hospital|dentista|laboratorio)/.test(lower)) {
    return 'Saúde e Academia';
  }
  if (/(netflix|spotify|icloud|amazon prime|vivo|claro|tim|internet|assinatura|google one)/.test(lower)) {
    return 'Assinaturas';
  }
  if (/(curso|faculdade|alura|udemy|livro|escola|byu)/.test(lower)) {
    return 'Educação';
  }
  if (/(cinema|ingresso|viagem|hotel|airbnb|lazer|bar|show)/.test(lower)) {
    return 'Lazer';
  }
  if (/(fatura|cartao|anuidade)/.test(lower)) {
    return 'Cartão de Crédito';
  }
  if (/(dizimo|oferta|igreja|doacao)/.test(lower)) {
    return 'Dízimo e Ofertas';
  }
  if (/(invest|rdb|cdb|tesouro|corretora|aporte|reserva|cofrinho)/.test(lower)) {
    return 'Reserva / Metas';
  }
  return 'Outros';
}

/**
 * Compara transações de um extrato contra os lançamentos já existentes nos meses
 * correspondentes, marcando duplicatas por data + valor + descrição.
 */
export function markDuplicateBankTransactions(
  incoming: BankTransaction[],
  existingMonths: Record<string, MonthlyFinanceRecord | undefined>,
  overrideDateMonthKey?: string,
): DeduplicatedBankTransaction[] {
  const existingFingerprints = new Set<string>();

  for (const record of Object.values(existingMonths)) {
    if (!record) continue;
    for (const inc of record.incomes) {
      existingFingerprints.add(
        buildBankTransactionFingerprint(inc.date, inc.amount, inc.description),
      );
    }
    for (const exp of record.expenses) {
      existingFingerprints.add(
        buildBankTransactionFingerprint(exp.dueDate, exp.amount, exp.description),
      );
    }
  }

  return incoming.map((tx) => {
    const effectiveDate = overrideDateMonthKey
      ? `${overrideDateMonthKey}-${tx.date.slice(8, 10)}`
      : tx.date;
    const fp = buildBankTransactionFingerprint(effectiveDate, tx.amount, tx.description);
    const isDuplicate = existingFingerprints.has(fp);
    return {
      ...tx,
      isDuplicate,
      inferredCategory: inferCategoryFromBankTransaction(tx),
    };
  });
}

export class OfxBankSyncAdapter implements BankSyncProvider {
  readonly id = 'ofx' as const;

  isConfigured(): boolean {
    return true;
  }

  async listConnections(_userId: string): Promise<BankConnection[]> {
    void _userId;
    return [];
  }

  async syncTransactions(params: BankSyncParams): Promise<BankSyncResult> {
    return {
      ok: false,
      provider: this.id,
      code: 'not_supported',
      message: `O adaptador OFX opera via importação de extrato (${params.connectionId}). Para sincronização automática, ative BANK_SYNC_PROVIDER=open-finance.`,
    };
  }

  async importStatement(
    input: BankStatementImportInput,
  ): Promise<BankStatementImportResult> {
    const lowerName = input.fileName?.toLowerCase() ?? '';
    const format =
      input.format ??
      (lowerName.endsWith('.csv')
        ? 'csv'
        : lowerName.endsWith('.qfx')
          ? 'qfx'
          : /<OFX>/i.test(input.content)
            ? 'ofx'
            : 'csv');

    if (format === 'csv') {
      return parseCsvStatement(input.content);
    }
    if (format === 'ofx' || format === 'qfx') {
      return parseOfxStatement(input.content);
    }

    return {
      ok: false,
      provider: this.id,
      code: 'unsupported_format',
      message: 'Formato não suportado. Envie um extrato .ofx, .qfx ou .csv.',
    };
  }
}

export const ofxBankSyncAdapter = new OfxBankSyncAdapter();
