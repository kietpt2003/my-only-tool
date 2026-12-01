import React from 'react';

import LanguageFieldControl from '../language-import/components/LanguageFieldControl';
import { languageImportProviders } from '../language-import/providers';
import { downloadLanguageKeys } from '../language-import/downloadLanguageKeys';
import type { LanguageImportProvider, LanguageKeyRow, LanguageKeysViewer } from '../language-import/types';

const inputClass = 'block w-full mt-2 px-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500';
const pageSize = 50;

const ProviderKeysViewer: React.FC<{ provider: LanguageImportProvider; viewer: LanguageKeysViewer }> = ({ provider, viewer }) => {
  const [baseUrl, setBaseUrl] = React.useState(viewer.defaultBaseUrl);
  const [token, setToken] = React.useState('');
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [rows, setRows] = React.useState<LanguageKeyRow[] | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [group, setGroup] = React.useState('');
  const [page, setPage] = React.useState(1);
  const activeRequest = React.useRef<AbortController | null>(null);
  const activeExport = React.useRef<AbortController | null>(null);
  const [exportFormat, setExportFormat] = React.useState<'js' | 'xlsx' | null>(null);
  const [exportError, setExportError] = React.useState('');
  const [exportMessage, setExportMessage] = React.useState('');

  React.useEffect(() => () => { activeRequest.current?.abort(); activeExport.current?.abort(); }, []);

  const clearExport = () => {
    activeExport.current?.abort();
    activeExport.current = null;
    setExportFormat(null);
    setExportError('');
    setExportMessage('');
  };

  const clearResults = () => {
    clearExport();
    activeRequest.current?.abort();
    activeRequest.current = null;
    setRows(null);
    setError('');
    setIsLoading(false);
    setSearch('');
    setGroup('');
    setPage(1);
  };

  const updateField = (id: string, value: string) => {
    clearResults();
    setValues(current => {
      const next = { ...current, [id]: value };
      const changed = new Set([id]);
      for (const field of viewer.fields) {
        if (field.dependsOn && changed.has(field.dependsOn)) { next[field.id] = ''; changed.add(field.id); }
      }
      return next;
    });
  };

  const loadKeys = async (event: React.FormEvent) => {
    event.preventDefault();
    if (activeRequest.current) return;
    for (const field of viewer.fields) {
      const validation = field.validate(values[field.id] || '');
      if (validation) { setError(`${field.label}: ${validation}`); return; }
    }
    const controller = new AbortController();
    clearExport();
    activeRequest.current = controller;
    setRows(null);
    setError('');
    setIsLoading(true);
    setPage(1);
    try {
      const data = await viewer.fetchKeys({ baseUrl, token, values, signal: controller.signal });
      if (!controller.signal.aborted) setRows(data);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof TypeError
        ? 'Không thể kết nối API. Vui lòng kiểm tra địa chỉ môi trường và thử lại.'
        : cause instanceof Error ? cause.message : 'Không thể tải key ngôn ngữ.');
    } finally {
      if (activeRequest.current === controller) { activeRequest.current = null; setIsLoading(false); }
    }
  };

  const exportKeys = async (format: 'js' | 'xlsx') => {
    if (!rows?.length || activeExport.current) return;
    const controller = new AbortController();
    activeExport.current = controller;
    setExportFormat(format);
    setExportError('');
    setExportMessage('');
    try {
      await (viewer.exportKeys || downloadLanguageKeys)({ format, rows, fileName: `${provider.id}-language-keys`, signal: controller.signal });
      if (!controller.signal.aborted) setExportMessage(`Đã tạo file ${format === 'js' ? 'JS' : 'Excel'} gồm ${rows.length.toLocaleString('vi-VN')} key.`);
    } catch (cause) {
      if (!controller.signal.aborted) setExportError(cause instanceof Error ? cause.message : 'Không thể xuất file key ngôn ngữ.');
    } finally {
      if (activeExport.current === controller) { activeExport.current = null; setExportFormat(null); }
    }
  };

  const groups = React.useMemo(() => Array.from(new Set((rows || []).map(row => row.group))), [rows]);
  const filteredRows = React.useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (rows || []).filter(row => (!group || row.group === group) && (!query ||
      [row.group, row.key, row.value].some(value => value.toLocaleLowerCase().includes(query))));
  }, [rows, search, group]);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">{viewer.description}</p>
      <form onSubmit={loadKeys} className="space-y-5" aria-busy={isLoading}>
        <label className="block text-sm font-semibold text-slate-700">
          Địa chỉ API xem ngôn ngữ
          <input type="url" required value={baseUrl} onChange={event => { clearResults(); setBaseUrl(event.target.value); setValues({}); }} className={inputClass} spellCheck={false} />
        </label>
        {(viewer.showBearerToken || viewer.requiresBearerToken) && <label className="block text-sm font-semibold text-slate-700">
          Bearer token của {provider.name}{!viewer.requiresBearerToken && ' (không bắt buộc)'}
          <input type="password" required={Boolean(viewer.requiresBearerToken)} value={token} onChange={event => { clearResults(); setToken(event.target.value); }} className={inputClass} autoComplete="off" spellCheck={false} placeholder="Dán token hoặc Bearer token" />
          <span className="block mt-1 text-xs font-normal text-slate-500">Token chỉ giữ trong form hiện tại, không lưu vào trình duyệt.</span>
        </label>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {viewer.fields.map(field => <LanguageFieldControl key={field.id} field={field} baseUrl={baseUrl} parentValue={field.dependsOn ? values[field.dependsOn] || '' : ''} value={values[field.id] || ''} onChange={value => updateField(field.id, value)} />)}
        </div>
        <button type="submit" disabled={isLoading || viewer.fields.some(field => !values[field.id])} className="px-5 py-3 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed">
          {isLoading ? 'Đang tải...' : rows === null ? 'Xem danh sách' : 'Tải lại danh sách'}
        </button>
      </form>
      {isLoading && <p role="status" className="text-sm text-slate-500">Đang tải key ngôn ngữ...</p>}
      {error && <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 whitespace-pre-wrap break-words">{error}</div>}
      {rows !== null && <div className="space-y-4">
        <p role="status" className="text-sm font-semibold text-slate-700">Tổng cộng {rows.length.toLocaleString('vi-VN')} key</p>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => exportKeys('js')} disabled={!rows.length || exportFormat !== null} className="px-4 py-2.5 border border-teal-200 rounded-lg text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50 disabled:cursor-not-allowed">{exportFormat === 'js' ? 'Đang xuất JS...' : 'Xuất JS'}</button>
            <button type="button" onClick={() => exportKeys('xlsx')} disabled={!rows.length || exportFormat !== null} className="px-4 py-2.5 border border-teal-200 rounded-lg text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50 disabled:cursor-not-allowed">{exportFormat === 'xlsx' ? 'Đang xuất Excel...' : 'Xuất Excel'}</button>
          </div>
          <p className="text-xs text-slate-500">Xuất toàn bộ key của ngôn ngữ đã chọn, không phụ thuộc tìm kiếm và phân trang.</p>
          {exportError && <p role="alert" className="text-sm text-red-700">{exportError}</p>}
          {exportMessage && <p role="status" className="text-sm text-teal-700">{exportMessage}</p>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="text-sm font-semibold text-slate-700">
            Tìm key hoặc nội dung
            <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} className={inputClass} placeholder="Nhập key, bản dịch hoặc nhóm" />
          </label>
          {groups.length > 1 && <label className="text-sm font-semibold text-slate-700">
            {viewer.groupLabel || 'Nhóm'}
            <select value={group} onChange={event => { setGroup(event.target.value); setPage(1); }} className={inputClass}>
              <option value="">Tất cả nhóm</option>
              {groups.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>}
        </div>
        {filteredRows.length === 0 ? <p className="p-6 text-center text-sm text-slate-500 bg-slate-50 rounded-xl">{rows.length === 0 ? 'Chưa có key ngôn ngữ cho lựa chọn này.' : 'Không có key phù hợp với bộ lọc.'}</p> : <>
          {viewer.renderRows ? viewer.renderRows(pageRows) : <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full table-fixed text-sm text-left">
              <caption className="sr-only">Key ngôn ngữ của {provider.name}</caption>
              <thead className="bg-slate-50 text-slate-700"><tr>
                <th scope="col" className="p-3 w-28">{viewer.groupLabel || 'Nhóm'}</th>
                <th scope="col" className="p-3 w-1/3">Key</th>
                <th scope="col" className="p-3">Nội dung</th>
              </tr></thead>
              <tbody>{pageRows.map(row => <tr key={JSON.stringify([row.group, row.key])} className="border-t border-slate-100 align-top">
                <td className="p-3 break-words text-slate-500">{row.group}</td>
                <td className="p-3 break-words whitespace-pre-wrap font-mono text-slate-700">{row.key}</td>
                <td className="p-3 break-words whitespace-pre-wrap text-slate-700">{row.value || <span className="text-slate-400">(Trống)</span>}</td>
              </tr>)}</tbody>
            </table>
          </div>}
          <nav aria-label="Phân trang key ngôn ngữ" className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
            <span>{filteredRows.length.toLocaleString('vi-VN')} kết quả · Trang {currentPage}/{totalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="px-4 py-2 border border-slate-200 rounded-lg disabled:opacity-40">Trước</button>
              <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} className="px-4 py-2 border border-slate-200 rounded-lg disabled:opacity-40">Sau</button>
            </div>
          </nav>
        </>}
      </div>}
    </div>
  );
};

const ViewLanguageKeys: React.FC = () => {
  const [appId, setAppId] = React.useState('');
  const apps = languageImportProviders.filter(app => app.viewer);
  const provider = apps.find(app => app.id === appId);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 mt-4 space-y-5">
      <h4 className="text-xl font-bold text-slate-800">Xem key ngôn ngữ đã upload</h4>
      <label className="block text-sm font-semibold text-slate-700">
        Chọn app
        <select value={appId} onChange={event => setAppId(event.target.value)} className={inputClass}>
          <option value="">Chọn app để bắt đầu</option>
          {apps.map(app => <option key={app.id} value={app.id}>{app.name}</option>)}
        </select>
      </label>
      {provider?.viewer && <>
        <a href={provider.viewer.swaggerUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-teal-700 underline">Swagger {provider.name}</a>
        <ProviderKeysViewer key={provider.id} provider={provider} viewer={provider.viewer} />
      </>}
    </div>
  );
};

export default ViewLanguageKeys;
