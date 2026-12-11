import React from 'react';

import { useStore } from '@/store';
import RedmineIssueFields from './RedmineIssueFields';
import RedmineAttachments, { IssueUpload } from './RedmineAttachments';
import { IssueFormData, IssueValue, issuePayload, mergeFormValues } from './issueForm';
import { CreationTask, TaskCreationScope, taskCreationOptions } from './taskCreationFilters';
import { apiRedmine } from '@/services/apiRedmine';

interface ProjectNode {
  id: number;
  name: string;
  level: number;
  identifier?: string;
}

interface CreateTaskProps {
  initialProjectId?: number;
  initialFilters?: TaskCreationScope;
  initialTrackerId?: number;
  initialParent?: { id: number; subject: string };
  onCreated?: () => void;
  onBusyChange?: (busy: boolean) => void;
}

const RedmineCreateTaskTab: React.FC<CreateTaskProps> = ({ initialProjectId, initialTrackerId, initialParent, initialFilters, onCreated, onBusyChange }) => {
  const { redmineUserStore: { redmineUrl } } = useStore();
  const [projects, setProjects] = React.useState<ProjectNode[]>([]);
  const [tasksByProject, setTasksByProject] = React.useState<Record<string, CreationTask[]>>({});
  const [scope, setScope] = React.useState<TaskCreationScope>(initialFilters || { onlyMyTasks: false, recentOnly: true, includeInactiveProjects: false, favoritesOnly: false });
  const scopeRef = React.useRef(scope);
  const filtersInitialized = React.useRef(Boolean(initialFilters));
  const treeRequest = React.useRef<AbortController | null>(null);
  const [isTreeLoading, setIsTreeLoading] = React.useState(true);
  const [treeError, setTreeError] = React.useState('');
  const [syncedAt, setSyncedAt] = React.useState('Never');
  const [projectId, setProjectId] = React.useState(initialProjectId ? String(initialProjectId) : '');
  const [parentId, setParentId] = React.useState(initialParent ? String(initialParent.id) : '');
  const [projectSearch, setProjectSearch] = React.useState('');
  const [taskSearch, setTaskSearch] = React.useState('');
  const [tracker, setTracker] = React.useState(initialTrackerId ? String(initialTrackerId) : '');
  const [form, setForm] = React.useState<IssueFormData | null>(null);
  const [values, setValues] = React.useState<Record<string, IssueValue>>({});
  const [uploads, setUploads] = React.useState<IssueUpload[]>([]);
  const [isUploading, setIsUploading] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [reload, setReload] = React.useState(0);

  const loadTree = async (forceReload = false, nextScope = scopeRef.current) => {
    treeRequest.current?.abort();
    const request = new AbortController();
    treeRequest.current = request;
    setIsTreeLoading(true); setTreeError('');
    try {
      const favorites = await apiRedmine.getFavoriteProjects(request.signal);
      if (request.signal.aborted) return;
      if (!filtersInitialized.current) {
        filtersInitialized.current = true;
        nextScope = { ...nextScope, favoritesOnly: favorites.data.projectIds.length > 0 };
        scopeRef.current = nextScope;
        setScope(nextScope);
      }
      const response = nextScope.favoritesOnly && !favorites.data.projectIds.length
        ? { data: [] }
        : await apiRedmine.getFullProjectTree(forceReload, nextScope.onlyMyTasks, request.signal, nextScope.recentOnly, nextScope.includeInactiveProjects, nextScope.favoritesOnly ? favorites.data.projectIds : undefined);
      if (request.signal.aborted) return;
      const options = taskCreationOptions(response.data);
      setProjects(options.projects);
      setTasksByProject(options.tasksByProject);
      setSyncedAt(new Date().toLocaleString());
    } catch (error: any) {
      if (request.signal.aborted) return;
      setTreeError(error.response?.data?.message || 'Unable to load projects and parent tasks. Please try Sync Now.');
      setProjects([]); setTasksByProject({});
    } finally {
      if (!request.signal.aborted) setIsTreeLoading(false);
    }
  };
  React.useEffect(() => {
    void loadTree();
    return () => treeRequest.current?.abort();
  }, []);
  const changeFilter = (key: keyof TaskCreationScope, value: boolean) => {
    const nextScope = { ...scopeRef.current, [key]: value };
    filtersInitialized.current = true;
    scopeRef.current = nextScope;
    setScope(nextScope);
    void loadTree(key === 'recentOnly' && !value, nextScope);
  };
  const tasks = tasksByProject[projectId] || [];
  const projectInScope = projects.some(project => String(project.id) === projectId);
  const parentInScope = !parentId || tasks.some(task => String(task.id) === parentId);

  React.useEffect(() => {
    if (!projectId) { setForm(null); setIsLoading(false); return; }
    const request = new AbortController();
    setIsLoading(true);
    setError('');
    const params: Record<string, string> = {};
    if (parentId) params.parent_issue_id = parentId;
    if (tracker) params.tracker_id = tracker;
    apiRedmine.getProjectTaskOptions(projectId, params, request.signal).then(response => {
      if (request.signal.aborted) return;
      if (!response.data.data.fields?.length) throw new Error('This project has no available task form.');
      const next = response.data.data;
      setForm(next);
      setValues(previous => mergeFormValues(next.fields, previous));
    }).catch(error => {
      if (request.signal.aborted) return;
      setForm(null);
      setError(error.response?.data?.message || error.message || 'Unable to load task options.');
    }).finally(() => { if (!request.signal.aborted) setIsLoading(false); });
    return () => request.abort();
  }, [projectId, parentId, tracker, reload]);

  const change = (key: string, value: IssueValue) => {
    setNotice('');
    setValues(previous => ({ ...previous, [key]: value }));
    if (key === 'tracker_id') setTracker(String(value));
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || isLoading || isSaving || isUploading || isTreeLoading || treeError || !projectInScope || !parentInScope) return;
    setIsSaving(true); setError(''); setNotice('');
    try {
      const payload = issuePayload(form.fields.filter(field => !['project_id', 'parent_issue_id'].includes(field.key)), values);
      await apiRedmine.createTask({ ...payload, project_id: projectId, parent_issue_id: parentId || null, ...(uploads.length ? { uploads } : {}) });
      setNotice('Task created successfully.');
      setValues({}); setUploads([]); setReload(value => value + 1);
      void loadTree(true);
      onCreated?.();
    } catch (error: any) { setError(error.response?.data?.message || 'Unable to create task.'); }
    finally { setIsSaving(false); }
  };
  const busy = isSaving || isUploading;
  React.useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const visibleFields = form?.fields.filter(field => !['project_id', 'parent_issue_id'].includes(field.key)) || [];
  const selectedProject = projects.find(project => String(project.id) === projectId);
  const selectedTask = tasks.find(task => String(task.id) === parentId) || initialParent;

  return <div className="space-y-4">
    <h3 className="text-sm font-bold text-slate-800">Create New Task / Sub-task</h3>
    <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-slate-100">
      <button type="button" disabled={busy || isTreeLoading} onClick={() => { void loadTree(true); setReload(value => value + 1); }} className="px-4 py-2 bg-slate-900 hover:bg-teal-600 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-md">
        <svg className={`w-3.5 h-3.5 ${isTreeLoading ? 'animate-spin' : ''}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2.5" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
        Sync Now
      </button>
      {([
        ['onlyMyTasks', 'Only My Tasks'],
        ['recentOnly', 'Created: Last 2 Months'],
        ['includeInactiveProjects', 'Include Inactive Projects'],
        ['favoritesOnly', '★ Only Favorite Projects'],
      ] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 cursor-pointer bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50">
        <input type="checkbox" disabled={busy} checked={scope[key]} onChange={event => changeFilter(key, event.target.checked)} className="accent-teal-600 cursor-pointer w-4 h-4 rounded" />
        {label}
      </label>)}
    </div>
    <p role="status" className="text-xs text-slate-500">{isTreeLoading ? 'Syncing projects and parent tasks...' : `${projects.length} projects · Last synced: ${syncedAt}`}</p>
    {treeError && <p role="alert" className="text-sm text-rose-600">{treeError}</p>}
    {!isTreeLoading && !treeError && !projects.length && <p role="status" className="text-xs text-slate-500">No projects match the current filters.</p>}
    {!isTreeLoading && !treeError && ((projectId && !projectInScope) || !parentInScope) && <p role="alert" className="text-xs text-amber-700">The selected project or parent task is outside the current filters. Choose an available option or adjust the filters before creating a task.</p>}
    <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-5 max-w-4xl space-y-5">
      <label className="block space-y-1.5 text-xs font-bold text-slate-700">Target Project <span className="text-red-500">*</span>
        <input aria-label="Search projects" placeholder="Search project name or ID..." disabled={busy || isTreeLoading} value={projectSearch} onChange={event => setProjectSearch(event.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
        <select aria-label="Target Project" required disabled={busy || isTreeLoading || Boolean(treeError)} value={projectId} onChange={event => {
          setProjectId(event.target.value); setParentId(''); setTracker(''); setValues({}); setForm(null); setNotice('');
        }} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
          <option value="">-- Select Project --</option>
          {projects.filter(project => String(project.id) === projectId || `${project.id} ${project.name}`.toLowerCase().includes(projectSearch.toLowerCase())).map(project => <option key={project.id} value={project.id}>{'　'.repeat(project.level)}#{project.id} {project.name}</option>)}
          {projectId && !selectedProject && <option disabled value={projectId}>Project #{projectId} — outside current filters</option>}
        </select>
      </label>
      {projectId && redmineUrl && <a href={`${redmineUrl}/projects/${selectedProject?.identifier || projectId}`} target="_blank" rel="noreferrer" className="inline-block text-xs text-teal-700 underline">Open project #{projectId} in Redmine</a>}
      <label className="block space-y-1.5 text-xs font-bold text-slate-700">Parent Task (Optional)
        <input aria-label="Search parent tasks" placeholder="Search task name or ID..." disabled={!projectInScope || busy || isTreeLoading || Boolean(treeError)} value={taskSearch} onChange={event => setTaskSearch(event.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
        <select aria-label="Parent Task" disabled={!projectInScope || busy || isTreeLoading || Boolean(treeError)} value={parentId} onChange={event => setParentId(event.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
          <option value="">-- No Parent (Main Task) --</option>
          {tasks.filter(task => String(task.id) === parentId || `${task.id} ${task.subject}`.toLowerCase().includes(taskSearch.toLowerCase())).map(task => <option key={task.id} value={task.id}>{task.parent ? '　' : ''}#{task.id} {task.subject}</option>)}
          {parentId && !tasks.some(task => String(task.id) === parentId) && <option disabled value={parentId}>#{parentId} {selectedTask?.subject || ''} — outside current filters</option>}
        </select>
      </label>
      {parentId && redmineUrl && <a href={`${redmineUrl}/issues/${parentId}`} target="_blank" rel="noreferrer" className="inline-block text-xs text-teal-700 underline">Open parent task #{parentId} in Redmine</a>}
      {isLoading && <p role="status" className="text-sm text-slate-500">Loading Redmine form...</p>}
      <RedmineIssueFields fields={visibleFields} values={values} disabled={busy || isLoading} onChange={change} />
      {form?.canUpload && <RedmineAttachments uploads={uploads} onChange={setUploads} onBusy={setIsUploading} disabled={busy} />}
      {error && <p role="alert" className="text-sm text-rose-600">{error} <button type="button" disabled={busy} onClick={() => setReload(value => value + 1)} className="underline cursor-pointer">Retry loading form</button></p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      <button type="submit" disabled={!projectInScope || !parentInScope || Boolean(treeError) || !form || busy || isLoading || isTreeLoading} className="px-5 py-2 bg-teal-600 text-white rounded-lg text-sm font-bold cursor-pointer disabled:opacity-50">{isSaving ? 'Creating...' : isUploading ? 'Uploading...' : 'Create Task'}</button>
    </form>
  </div>;
};
export default RedmineCreateTaskTab;
