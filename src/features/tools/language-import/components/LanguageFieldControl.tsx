import React from 'react';

import type { LanguageImportField, LanguageImportOption } from '../types';

const inputClass = 'block w-full mt-2 px-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500';

const LanguageFieldControl: React.FC<{
  field: LanguageImportField;
  baseUrl: string;
  parentValue: string;
  value: string;
  onChange: (value: string) => void;
}> = ({ field, baseUrl, parentValue, value, onChange }) => {
  const [options, setOptions] = React.useState<LanguageImportOption[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [retry, setRetry] = React.useState(0);
  const waitingForParent = Boolean(field.dependsOn && !parentValue);

  React.useEffect(() => {
    if (!field.loadOptions) return;
    const controller = new AbortController();
    setOptions([]);
    setError('');
    setIsLoading(!waitingForParent);
    if (waitingForParent) return () => controller.abort();
    const loadOptions = field.loadOptions;
    const timer = window.setTimeout(async () => {
      try {
        const data = await loadOptions({ baseUrl, parentValue, signal: controller.signal });
        if (!controller.signal.aborted) setOptions(data);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Không thể tải danh sách.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [field, baseUrl, parentValue, waitingForParent, retry]);

  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700">
        {field.label}
        {field.loadOptions ? (
          <select required value={value} onChange={event => onChange(event.target.value)} disabled={waitingForParent || isLoading || Boolean(error) || options.length === 0} className={inputClass}>
            <option value="">{waitingForParent ? 'Chọn quốc gia trước' : isLoading ? 'Đang tải...' : error ? 'Không thể tải danh sách' : options.length === 0 ? 'Không có dữ liệu' : field.placeholder || 'Chọn giá trị'}</option>
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        ) : (
          <input type="text" required value={value} onChange={event => onChange(event.target.value)} placeholder={field.placeholder} spellCheck={false} className={inputClass} />
        )}
        {field.help && <span className="block mt-1 text-xs font-normal text-slate-500">{field.help}</span>}
      </label>
      {error && <div role="alert" className="mt-2 text-xs text-red-700">{error} <button type="button" onClick={() => setRetry(current => current + 1)} className="underline font-semibold">Thử lại</button></div>}
    </div>
  );
};

export default LanguageFieldControl;
