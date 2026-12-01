import React from 'react';

import LanguageFieldControl from '../language-import/components/LanguageFieldControl';
import AppEnvironmentSelect from '../language-import/components/AppEnvironmentSelect';
import { languageImportProviders } from '../language-import/providers';
import type { LanguageImportProvider, LanguageImportResult } from '../language-import/types';

const inputClass = 'block w-full mt-2 px-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500';
const buttonClass = 'px-5 py-3 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed';

const ProviderUploadForm: React.FC<{ provider: LanguageImportProvider; onBusyChange: (busy: boolean) => void }> = ({ provider, onBusyChange }) => {
  const [baseUrl, setBaseUrl] = React.useState(provider.defaultBaseUrl);
  const [lookupBaseUrl, setLookupBaseUrl] = React.useState(provider.defaultLookupBaseUrl || provider.defaultBaseUrl);
  const [token, setToken] = React.useState('');
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [file, setFile] = React.useState<File | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [result, setResult] = React.useState<LanguageImportResult | null>(null);
  const activeRequest = React.useRef<AbortController | null>(null);
  const fileInput = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => () => activeRequest.current?.abort(), []);

  const clearFeedback = () => { setError(''); setResult(null); };
  const setFieldValue = (fieldId: string, value: string) => {
    setValues(current => {
      const next = { ...current, [fieldId]: value };
      const changed = new Set([fieldId]);
      for (const field of provider.fields) {
        if (field.dependsOn && changed.has(field.dependsOn)) { next[field.id] = ''; changed.add(field.id); }
      }
      return next;
    });
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (activeRequest.current) return;
    clearFeedback();
    for (const field of provider.fields) {
      const validation = field.validate(values[field.id] || '');
      if (validation) { setError(`${field.label}: ${validation}`); return; }
    }
    if (!file || !file.size) { setError('Vui lòng chọn file có dữ liệu.'); return; }

    const controller = new AbortController();
    activeRequest.current = controller;
    setIsUploading(true);
    onBusyChange(true);
    try {
      const response = await provider.upload({ baseUrl, token, values, file, signal: controller.signal });
      if (!controller.signal.aborted) {
        setResult(response);
        setFile(null);
        if (fileInput.current) fileInput.current.value = '';
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof TypeError
          ? `Không nhận được phản hồi từ API. Kiểm tra kết nối, địa chỉ API và cấu hình CORS cho trang này. Nếu đã gửi file, kiểm tra trên ${provider.name} trước khi upload lại.`
          : cause instanceof Error ? cause.message : 'Không thể upload file.');
      }
    } finally {
      activeRequest.current = null;
      onBusyChange(false);
      if (!controller.signal.aborted) setIsUploading(false);
    }
  };

  return (
    <form onSubmit={handleUpload} onChange={clearFeedback} className="space-y-5" aria-busy={isUploading}>
      <p className="text-sm text-slate-600">{provider.description}</p>
      <fieldset disabled={isUploading} className="space-y-5 disabled:opacity-70">
        <label className="block text-sm font-semibold text-slate-700">
          Địa chỉ API
          <input type="url" required value={baseUrl} onChange={event => setBaseUrl(event.target.value)} className={inputClass} spellCheck={false} />
          <span className="block mt-1 text-xs font-normal text-slate-500">Mặc định là môi trường DEV. Chọn đúng địa chỉ trước khi upload. Môi trường khác cần cho phép CORS từ trang này.</span>
        </label>
        {provider.defaultLookupBaseUrl && <div className="space-y-2">
          <AppEnvironmentSelect environments={provider.appEnvironments || []} value={lookupBaseUrl} onChange={apiUrl => { setLookupBaseUrl(apiUrl); setValues({}); }} />
          <p className="text-xs text-slate-500">Dùng để lấy danh sách quốc gia và ngôn ngữ trên app. Lựa chọn này độc lập với Địa chỉ API upload.</p>
        </div>}
        {(provider.showBearerToken || provider.requiresBearerToken) && <label className="block text-sm font-semibold text-slate-700">
          Bearer token của {provider.name}
          <input type="password" required={Boolean(provider.requiresBearerToken)} value={token} onChange={event => setToken(event.target.value)} className={inputClass} autoComplete="off" spellCheck={false} placeholder="Dán token hoặc Bearer token" />
          <span className="block mt-1 text-xs font-normal text-slate-500">Token chỉ giữ trong form hiện tại, không lưu vào trình duyệt.</span>
        </label>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {provider.fields.map(field => (
            <LanguageFieldControl key={field.id} field={field} baseUrl={lookupBaseUrl} parentValue={field.dependsOn ? values[field.dependsOn] || '' : ''} value={values[field.id] || ''} onChange={value => setFieldValue(field.id, value)} />
          ))}
        </div>
        <label className="block p-5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700">
          File key ngôn ngữ
          <input ref={fileInput} type="file" required accept={provider.accept} onChange={event => setFile(event.target.files?.[0] || null)} className="block w-full mt-3 text-sm file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-teal-50 file:text-teal-700 file:font-semibold cursor-pointer" />
          <span className="block mt-2 text-xs font-normal text-slate-500">{provider.fileHelp}</span>
        </label>
        <button type="submit" disabled={!file || provider.fields.some(field => !values[field.id])} className={buttonClass}>
          {isUploading ? 'Đang upload...' : `Upload lên ${provider.name}`}
        </button>
      </fieldset>
      {isUploading && <p role="status" className="text-sm text-slate-600">Đang gửi file đến {provider.name}. Vui lòng giữ form mở để nhận kết quả.</p>}
      {error && <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 whitespace-pre-wrap break-words">{error}</div>}
      {result && <div role="status" className="p-4 bg-teal-50 border border-teal-200 rounded-xl text-sm text-teal-900 whitespace-pre-wrap break-words">{result.message} (Mã: {result.statusCode})</div>}
    </form>
  );
};

const FormUploadLanguageKeys: React.FC = () => {
  const [appId, setAppId] = React.useState('');
  const [isUploading, setIsUploading] = React.useState(false);
  const provider = languageImportProviders.find(app => app.id === appId);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 mt-4 space-y-5">
      <h4 className="text-xl font-bold text-slate-800">Upload key ngôn ngữ</h4>
      <label className="block text-sm font-semibold text-slate-700">
        Chọn app
        <select value={appId} disabled={isUploading} onChange={event => setAppId(event.target.value)} className={inputClass}>
          <option value="">Chọn app để bắt đầu</option>
          {languageImportProviders.map(app => <option key={app.id} value={app.id}>{app.name}</option>)}
        </select>
      </label>
      {provider && <>
        <a href={provider.swaggerUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-teal-700 underline">Swagger {provider.name}</a>
        <ProviderUploadForm key={provider.id} provider={provider} onBusyChange={setIsUploading} />
      </>}
    </div>
  );
};

export default FormUploadLanguageKeys;
