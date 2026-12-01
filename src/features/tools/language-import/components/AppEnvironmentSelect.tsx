import React from 'react';

import type { LanguageAppEnvironment } from '../types';

const inputClass = 'block w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500';

const AppEnvironmentSelect: React.FC<{
  environments: readonly LanguageAppEnvironment[];
  value: string;
  onChange: (apiUrl: string) => void;
}> = ({ environments, value, onChange }) => {
  const id = React.useId();
  const initialEnvironment = environments.find(environment => environment.apiUrl === value);
  const [selected, setSelected] = React.useState(initialEnvironment?.id || 'other');
  const [customUrl, setCustomUrl] = React.useState(initialEnvironment ? '' : value);
  let link: string | undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') link = url.href;
  } catch { /* The custom input may be empty or still being typed. */ }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-700">Chọn môi trường trên App</label>
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <select id={id} value={selected} onChange={event => {
          const next = event.target.value;
          setSelected(next);
          onChange(next === 'other' ? customUrl : environments.find(environment => environment.id === next)!.apiUrl);
        }} className={`${inputClass} md:max-w-sm`}>
          {environments.map(environment => <option key={environment.id} value={environment.id}>{environment.label} — {environment.apiUrl}</option>)}
          <option value="other">Khác</option>
        </select>
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="min-w-0 text-sm text-teal-700 underline break-all">{value}</a>}
      </div>
      {selected === 'other' && <input type="url" required aria-label="API sử dụng dưới app" value={customUrl} onChange={event => {
        setCustomUrl(event.target.value);
        onChange(event.target.value);
      }} placeholder="Vui lòng nhập API sử dụng dưới app" spellCheck={false} className={inputClass} />}
    </div>
  );
};

export default AppEnvironmentSelect;
