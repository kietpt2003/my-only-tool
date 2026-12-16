export type IssueValue = string | string[] | boolean;
export interface IssueField {
  key: string;
  label: string;
  type: string;
  value: IssueValue;
  required: boolean;
  disabled: boolean;
  multiple: boolean;
  options: Array<{ id: string; name: string }>;
}
export interface IssueFormData {
  fields: IssueField[];
  canUpload: boolean;
}
export interface RedmineIssue {
  id: number;
  subject?: string;
  project?: { id: number; name: string };
  tracker?: { id: number; name: string };
  status?: { id: number; name: string };
  start_date?: string | null;
  due_date?: string | null;
  assigned_to?: { id: number; name: string } | null;
  priority?: { id: number; name: string };
  done_ratio?: number;
  attachments?: Array<{ id: number; filename: string; content_url: string }>;
  [key: string]: unknown;
}
export const formValues = (fields: IssueField[]) => Object.fromEntries(fields.map(field => [field.key, field.value]));

// Keep only fields present in this tracker/workflow. Edits send changed fields only.
export function issuePayload(fields: IssueField[], values: Record<string, IssueValue>, original?: Record<string, IssueValue>) {
  const payload: Record<string, unknown> = {};
  const customFields: Array<{ id: string; value: IssueValue }> = [];
  for (const field of fields) {
    if (field.disabled) continue;
    const value = values[field.key] ?? field.value;
    if (original && field.key !== 'lock_version' && JSON.stringify(value) === JSON.stringify(original[field.key])) continue;
    if (field.key.startsWith('custom:')) {
      customFields.push({ id: field.key.slice(7), value: typeof value === 'boolean' ? value ? '1' : '0' : value });
    } else {
      payload[field.key] = field.key === 'done_ratio' && value !== '' ? Number(value) : value;
    }
  }
  if (customFields.length) payload.custom_fields = customFields;
  return payload;
}

// Preserve typed values during a tracker/status refresh only if the new form accepts them.
export function mergeFormValues(fields: IssueField[], previous: Record<string, IssueValue>, reset: string[] = []) {
  return Object.fromEntries(fields.map(field => {
    const previousValue = previous[field.key];
    const allowed = field.type !== 'select' || (Array.isArray(previousValue)
      ? previousValue.every(value => field.options.some(option => option.id === value))
      : field.options.some(option => option.id === String(previousValue)));
    return [field.key, previousValue !== undefined && !reset.includes(field.key) && allowed ? previousValue : field.value];
  }));
}
