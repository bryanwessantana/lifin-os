import {
  MAX_IMPORT_FILE_BYTES,
  parseFinanceWorkbook,
  type ExcelImportResult,
} from './excelImporter';

/**
 * Executa o parse da planilha em Web Worker (com fallback seguro na thread principal)
 * validando o tamanho máximo do arquivo antes da leitura.
 */
export async function parseFinanceWorkbookWithWorker(
  file: File,
): Promise<ExcelImportResult> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(
      `O arquivo "${file.name}" excede o limite máximo de 10 MB.`,
    );
  }

  const buffer = await file.arrayBuffer();

  if (typeof Worker === 'undefined') {
    return parseFinanceWorkbook(buffer, file.name);
  }

  return new Promise<ExcelImportResult>((resolve, reject) => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(
        new URL('../workers/excelParser.worker.ts', import.meta.url),
      );
    } catch {
      // Fallback caso o ambiente não suporte Worker de módulo
      parseFinanceWorkbook(buffer, file.name).then(resolve, reject);
      return;
    }

    worker.onmessage = (
      e: MessageEvent<
        { ok: true; result: ExcelImportResult } | { ok: false; error: string }
      >,
    ) => {
      worker?.terminate();
      if (e.data.ok) {
        resolve(e.data.result);
      } else {
        reject(new Error(e.data.error));
      }
    };

    worker.onerror = () => {
      worker?.terminate();
      // Fallback seguro se o worker falhar ao carregar
      parseFinanceWorkbook(buffer, file.name).then(resolve, reject);
    };

    // Transfere uma cópia do buffer para permitir fallback caso worker falhe
    const copy = buffer.slice(0);
    worker.postMessage({ buffer: copy, fileName: file.name }, [copy]);
  });
}
