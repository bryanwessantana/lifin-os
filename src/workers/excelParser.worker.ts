import { parseFinanceWorkbook } from '../lib/excelImporter';

self.onmessage = async (
  event: MessageEvent<{ buffer: ArrayBuffer; fileName: string }>,
) => {
  try {
    const { buffer, fileName } = event.data;
    const result = await parseFinanceWorkbook(buffer, fileName);
    self.postMessage({ ok: true, result });
  } catch (err) {
    self.postMessage({
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Erro ao processar planilha no worker.',
    });
  }
};
