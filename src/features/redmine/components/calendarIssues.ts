import { apiRedmine } from '@/services/apiRedmine';
import { RedmineIssue } from './issueForm';

const isResolved = (issue: RedmineIssue) => issue.status?.name.trim().toLowerCase() === 'resolved';
const isComplete = (issue: RedmineIssue) => isResolved(issue) && issue.done_ratio === 100;

// Read fresh values before deciding whether an issue needs a write.
export async function resolveCalendarIssue(id: number): Promise<{ issue?: RedmineIssue; updated: boolean; warning?: string }> {
  const detail = (await apiRedmine.getTaskDetails(id)).data.data.issue;
  if (isComplete(detail)) return { issue: detail, updated: false };
  const editor = (await apiRedmine.getTaskEditor(id)).data.data;
  const issue = editor.issue;
  if (isComplete(issue)) return { issue, updated: false };
  const payload: Record<string, unknown> = {};
  if (!isResolved(issue)) {
    const status = editor.fields.find(field => field.key === 'status_id' && !field.disabled);
    const resolved = status?.options.find(option => option.name.trim().toLowerCase() === 'resolved');
    if (!resolved) throw new Error('Resolved is not available in this issue workflow.');
    payload.status_id = resolved.id;
  }
  if (issue.done_ratio !== 100) {
    const done = editor.fields.find(field => field.key === 'done_ratio' && !field.disabled);
    if (!done || (done.type === 'select' && !done.options.some(option => option.id === '100'))) {
      throw new Error('Done 100% is not editable in this issue workflow.');
    }
    payload.done_ratio = 100;
  }
  const lock = editor.fields.find(field => field.key === 'lock_version');
  if (lock) payload.lock_version = lock.value;
  const response = (await apiRedmine.updateTask(id, payload)).data;
  let saved = response.data;
  if (response.refreshRequired) {
    try { saved = (await apiRedmine.getTaskDetails(id)).data.data.issue; }
    catch { return { updated: true, warning: 'Saved, but unable to reload the confirmed status and Done %.' }; }
  }
  return { issue: saved, updated: true, warning: isComplete(saved) ? undefined : 'Saved, but the server did not return Resolved and Done 100%.' };
}
