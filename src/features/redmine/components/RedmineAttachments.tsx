import React from 'react';
import { apiRedmine } from '@/services/apiRedmine';

export interface IssueUpload { token: string; filename: string; content_type: string; description: string }
export default function RedmineAttachments({ uploads, onChange, onBusy, disabled }: { uploads: IssueUpload[]; onChange: (files: IssueUpload[]) => void; onBusy: (busy: boolean) => void; disabled: boolean }) {
  const [error, setError] = React.useState('');
  const id = React.useId();
  const upload = async (files: File[]) => {
    if (!files.length) return;
    setError('');
    if (files.some(file => file.size > 5 * 1024 * 1024)) { setError('Each attachment must be 5 MB or smaller.'); return; }
    onBusy(true);
    // Retain every successful upload if a later file fails.
    const next = [...uploads];
    try {
      for (const file of files) {
        const response = await apiRedmine.uploadTaskFile(file);
        next.push({ ...response.data, description: '' });
        onChange([...next]);
      }
    } catch { setError('Unable to upload a file. Uploaded files are retained; please retry the remaining file.'); }
    finally { onBusy(false); }
  };
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-xs font-bold text-slate-700">Files (maximum 5 MB each)</label>
    <input id={id} type="file" multiple disabled={disabled} onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ''; void upload(files); }} className="text-xs w-full" />
    {uploads.map((file, index) => <div key={file.token} className="flex flex-wrap items-center gap-2 text-xs">
      <span>{file.filename}</span>
      <input aria-label={`Description for ${file.filename}`} disabled={disabled} value={file.description} onChange={event => onChange(uploads.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} placeholder="Optional description" className="border border-slate-300 rounded px-2 py-1" />
      <button type="button" disabled={disabled} onClick={() => onChange(uploads.filter((_item, i) => i !== index))} className="text-rose-600 cursor-pointer">Remove</button>
    </div>)}
    {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
  </div>;
}
