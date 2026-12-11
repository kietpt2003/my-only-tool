const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/features/redmine/components/issueForm.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const api = {};
vm.runInNewContext(code, { exports: api });
const plain = value => JSON.parse(JSON.stringify(value));
const field = (key, value, extra = {}) => ({ key, value, type: 'text', disabled: false, required: false, options: [], ...extra });

test('create payload uses native IDs, represents unchecked Billable as 0, and keeps empty and zero values', () => {
  const fields = [field('subject', 'Task'), field('priority_id', '4'), field('status_id', '1'), field('done_ratio', '0'), field('custom:15', true, { type: 'checkbox' }), field('due_date', '')];
  const payload = api.issuePayload(fields, { ...api.formValues(fields), 'custom:15': false });
  assert.deepEqual(plain(payload), { subject: 'Task', priority_id: '4', status_id: '1', done_ratio: 0, due_date: '', custom_fields: [{ id: '15', value: '0' }] });
});

test('partial task edits preserve unrelated fields and can reset Done % to zero or clear an assignee', () => {
  const fields = [field('subject', 'Original'), field('done_ratio', '100'), field('assigned_to_id', '28'), field('lock_version', '3', { type: 'hidden' })];
  const original = api.formValues(fields);
  assert.deepEqual(plain(api.issuePayload(fields, { ...original, done_ratio: '0' }, original)), { done_ratio: 0, lock_version: '3' });
  assert.deepEqual(plain(api.issuePayload(fields, { ...original, assigned_to_id: '' }, original)), { assigned_to_id: '', lock_version: '3' });
});

test('tracker refresh discards unavailable Epic fields and invalid option values while retaining typed description', () => {
  const fields = [field('tracker_id', '7', { type: 'select', options: [{ id: '5' }, { id: '7' }] }), field('description', ''), field('custom:16', '', { type: 'select', options: [{ id: '' }, { id: 'S' }] })];
  const values = api.mergeFormValues(fields, { tracker_id: '7', description: 'Keep this', 'custom:1': 'CS', 'custom:15': true, 'custom:16': 'Wrong' });
  assert.deepEqual(plain(values), { tracker_id: '7', description: 'Keep this', 'custom:16': '' });
  assert.equal('custom_fields' in api.issuePayload(fields, values), true);
  assert.deepEqual(plain(api.issuePayload(fields, values).custom_fields), [{ id: '16', value: '' }]);
});

test('disabled fields are never submitted and native multiselect values remain arrays', () => {
  const fields = [field('due_date', '2026-12-11', { disabled: true }), field('custom:9', ['A'], { type: 'select', multiple: true })];
  assert.deepEqual(plain(api.issuePayload(fields, { 'custom:9': [] })), { custom_fields: [{ id: '9', value: [] }] });
});
