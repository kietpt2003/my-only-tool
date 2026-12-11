import React from 'react';
import { createPortal } from 'react-dom';
import { apiRedmine } from '@/services/apiRedmine';
import RedmineIssueFields from './RedmineIssueFields';
import RedmineAttachments, { IssueUpload } from './RedmineAttachments';
import { formValues, IssueFormData, IssueValue, issuePayload, mergeFormValues, RedmineIssue } from './issueForm';

export function TaskDialog({ title, onClose, busy = false, children }: { title: string; onClose: () => void; busy?: boolean; children: React.ReactNode }) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  React.useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); previous?.focus(); };
  }, []);
  return createPortal(<dialog ref={dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto w-[min(920px,calc(100vw-24px))] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl backdrop:bg-slate-900/40">
    <div className="flex items-center justify-between gap-3 mb-4">
      <h2 id={titleId} className="font-bold text-slate-900">{title}</h2>
      <button type="button" aria-label="Close task dialog" disabled={busy} onClick={onClose} className="px-3 py-1 rounded-lg bg-slate-100 cursor-pointer disabled:opacity-50">✕</button>
    </div>
    {children}
  </dialog>, document.body);
}

export type TaskEditMode = 'edit' | 'status' | 'done';
export default function RedmineTaskModal({ issueId, mode = 'edit', onClose, onSaved }: { issueId: number; mode?: TaskEditMode; onClose: () => void; onSaved: (issue: RedmineIssue, refreshRequired?: boolean) => void }) {
  const [form, setForm] = React.useState<(IssueFormData & { issue: RedmineIssue }) | null>(null);
  const [values, setValues] = React.useState<Record<string, IssueValue>>({});
  const original = React.useRef<Record<string, IssueValue> | null>(null);
  const [params, setParams] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [uploads, setUploads] = React.useState<IssueUpload[]>([]);
  const [error, setError] = React.useState('');
  const [reload, setReload] = React.useState(0);
  const selectedKey = mode === 'status' ? 'status_id' : mode === 'done' ? 'done_ratio' : null;

  React.useEffect(() => {
    const request = new AbortController();
    setLoading(true); setError('');
    apiRedmine.getTaskEditor(issueId, params, request.signal).then(response => {
      if (request.signal.aborted) return;
      const next = response.data.data;
      setForm(next);
      if (!original.current) {
        original.current = formValues(next.fields);
        setValues(original.current);
      } else setValues(previous => mergeFormValues(next.fields, previous));
    }).catch(error => {
      if (!request.signal.aborted) { setForm(null); setError(error.response?.data?.message || 'Unable to load this task.'); }
    }).finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [issueId, params, reload]);

  const change = (key: string, value: IssueValue) => {
    setValues(previous => ({ ...previous, [key]: value }));
    if (['project_id', 'tracker_id', 'status_id', 'assigned_to_id', 'parent_issue_id'].includes(key)) setParams(previous => ({ ...previous, [key]: String(value) }));
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || saving || loading || uploading) return;
    const fields = selectedKey ? form.fields.filter(field => field.key === selectedKey || field.key === 'lock_version') : form.fields;
    const payload = issuePayload(fields, values, original.current || undefined);
    if (uploads.length && !selectedKey) payload.uploads = uploads;
    if (!Object.keys(payload).some(key => key !== 'lock_version')) { setError('No task changes to save.'); return; }
    setSaving(true); setError('');
    try {
      const response = await apiRedmine.updateTask(issueId, payload);
      onSaved(response.data.data, response.data.refreshRequired);
      onClose();
    } catch (error: any) { setError(error.response?.data?.message || 'Unable to save this task.'); }
    finally { setSaving(false); }
  };
  const fields = form?.fields.filter(field => !selectedKey || field.key === selectedKey) || [];
  const canEdit = fields.some(field => field.type !== 'hidden' && !field.disabled);
  return <TaskDialog title={`${mode === 'status' ? 'Update Status' : mode === 'done' ? 'Update Done %' : 'Edit Task'} #${issueId}`} onClose={onClose} busy={saving || uploading}>
    {form?.issue.subject && <p className="mb-4 text-sm text-slate-600">{form.issue.subject}</p>}
    <form onSubmit={save} className="space-y-5">
      {loading && <p role="status" className="text-sm text-slate-500">Loading task and allowed values...</p>}
      {!loading && form && !canEdit && <p role="alert" className="text-sm text-amber-700">This field cannot be edited for the current task and workflow.</p>}
      <RedmineIssueFields fields={fields} values={values} onChange={change} disabled={loading || saving || uploading} />
      {!selectedKey && form?.canUpload && <RedmineAttachments uploads={uploads} onChange={setUploads} onBusy={setUploading} disabled={loading || saving || uploading} />}
      {!selectedKey && form?.issue.attachments?.map(file => <a key={file.id} href={file.content_url} target="_blank" rel="noreferrer" className="block text-xs text-teal-700 underline">{file.filename}</a>)}
      {error && <p role="alert" className="text-sm text-rose-600">{error} {!form && <button type="button" onClick={() => setReload(value => value + 1)} className="underline cursor-pointer">Retry</button>}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={saving || uploading} onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-lg text-sm cursor-pointer">Cancel</button>
        <button type="submit" disabled={loading || saving || uploading || !form || !canEdit} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold text-sm disabled:opacity-50 cursor-pointer">{saving ? 'Saving...' : uploading ? 'Uploading...' : 'Save Changes'}</button>
      </div>
    </form>
  </TaskDialog>;
}
