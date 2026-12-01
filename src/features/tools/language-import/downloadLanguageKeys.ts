import { apiTools } from '@/services/apiTools';
import type { LanguageKeysExportRequest } from './types';

export async function downloadLanguageKeys(request: LanguageKeysExportRequest): Promise<void> {
  let response;
  try {
    response = await apiTools.exportLanguageKeys({ format: request.format, rows: request.rows, fileName: request.fileName }, request.signal);
  } catch (cause) {
    const body = (cause as { response?: { data?: unknown } })?.response?.data;
    if (!request.signal.aborted && body instanceof Blob) {
      let message: string | undefined;
      try {
        const data = JSON.parse(await body.text());
        if (typeof data?.message === 'string') message = data.message;
      } catch { /* Non-JSON gateway errors keep the original HTTP error. */ }
      if (message) throw new Error(message);
    }
    throw cause;
  }
  if (request.signal.aborted) return;
  const disposition = response.headers['content-disposition'] as string | undefined;
  const fileName = disposition?.match(/filename="?([^";]+)"?/i)?.[1] || `${request.fileName}.${request.format}`;
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  try { anchor.click(); }
  finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
