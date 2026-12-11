import React from 'react';
import { IssueField, IssueValue } from './issueForm';

interface Props {
  fields: IssueField[];
  values: Record<string, IssueValue>;
  disabled?: boolean;
  onChange: (key: string, value: IssueValue) => void;
}
export default function RedmineIssueFields({ fields, values, disabled = false, onChange }: Props) {
  const prefix = React.useId();
  const controlClass = 'w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-teal-500 disabled:opacity-50 disabled:bg-slate-50';
  return <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
    {fields.filter(field => field.type !== 'hidden').map(field => {
      const id = `${prefix}-${field.key}`;
      const value = values[field.key] ?? field.value;
      const props = { id, disabled: disabled || field.disabled, required: field.required, className: controlClass };
      return <div key={field.key} className={field.type === 'textarea' || field.key === 'subject' ? 'space-y-1.5 md:col-span-2' : 'space-y-1.5'}>
        <label htmlFor={id} className="text-xs font-bold text-slate-700">{field.label}{field.required && <span className="text-red-500" aria-hidden="true"> *</span>}</label>
        {field.type === 'select' ? <select {...props} multiple={field.multiple} value={value as string | string[]}
          onChange={event => onChange(field.key, field.multiple ? Array.from(event.target.selectedOptions, option => option.value) : event.target.value)}>
          {!field.required && !field.multiple && !field.options.some(option => option.id === '') && <option value="">-- None --</option>}
          {field.options.map(option => <option key={option.id} value={option.id}>{option.name || '-- None --'}</option>)}
        </select> : field.type === 'textarea' ? <textarea {...props} rows={field.key === 'description' ? 5 : 3} value={String(value)} onChange={event => onChange(field.key, event.target.value)} />
          : field.type === 'checkbox' ? <input {...props} type="checkbox" className="block w-4 h-4 accent-teal-600" checked={Boolean(value)} onChange={event => onChange(field.key, event.target.checked)} />
          : <input {...props} type={field.type} value={String(value)} onChange={event => onChange(field.key, event.target.value)} />}
      </div>;
    })}
  </div>;
}
