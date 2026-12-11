const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/features/redmine/components/taskCreationFilters.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const api = {};
vm.runInNewContext(code, { exports: api });
const plain = value => JSON.parse(JSON.stringify(value));

test('nested projects and subtasks remain selectable within their project, in hierarchy order', () => {
  const result = plain(api.taskCreationOptions([{ id: 1, name: 'Root', identifier: 'root', tasks: [{ id: 10, subject: 'Task', subtasks: [{ id: 11, subject: 'Subtask', subtasks: [{ id: 12, subject: 'Nested' }] }] }], subProjects: [{ id: 2, name: 'Child', tasks: [{ id: 20, subject: 'Child project task' }] }] }]));
  assert.deepEqual(result.projects.map(project => [project.id, project.level]), [[1, 0], [2, 1]]);
  assert.deepEqual(result.tasksByProject['1'].map(task => task.id), [10, 11, 12]);
  assert.deepEqual(result.tasksByProject['1'][2].parent, { id: 11 });
  assert.deepEqual(result.tasksByProject['2'].map(task => task.id), [20]);
});

test('filtered trees do not add missing parents or projects back into the options', () => {
  const result = plain(api.taskCreationOptions([{ id: 2, name: 'Visible', tasks: [{ id: 20, subject: 'My task', parent: { id: 10 } }] }]));
  assert.deepEqual(result.projects.map(project => project.id), [2]);
  assert.deepEqual(result.tasksByProject['2'].map(task => task.id), [20]);
  assert.deepEqual(result.tasksByProject['2'][0].parent, { id: 10 });
  assert.deepEqual(plain(api.taskCreationOptions([])), { projects: [], tasksByProject: {} });
});
