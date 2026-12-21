import React from 'react';
import { createPortal } from 'react-dom';
import RedmineTaskModal, { TaskEditMode } from './RedmineTaskModal';
import { RedmineIssue } from './issueForm';
import { apiRedmine, MonthlyStatusPayload } from '@/services/apiRedmine';
import { resolveCalendarIssue } from './calendarIssues';
import RedmineLogTimeModal from './RedmineLogTimeModal';
import { isClosedIssue, statusTagClass, trackerTagClass } from './issueAppearance';

type CalendarLog = MonthlyStatusPayload['logs'][number];
type BulkTaskState = 'waiting' | 'processing' | 'updated' | 'skipped' | 'warning' | 'failed';
type BulkTask = { id: number; subject: string; href: string; state: BulkTaskState; message?: string };
const bulkStateLabels: Record<BulkTaskState, string> = {
  waiting: 'Waiting', processing: 'Processing...', updated: 'Updated', skipped: 'Already complete', warning: 'Needs attention', failed: 'Failed'
};

const formatIssueDate = (value?: string | null) => {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};

// Keep hover state local so opening details does not render the whole month again.
const CalendarLogCard: React.FC<{ log: CalendarLog; href: string; issue?: RedmineIssue; detailsFailed: boolean; busy: boolean; loadIssue: (id: number) => Promise<void>; onEdit: (id: number, mode: TaskEditMode) => void; onLogTime: () => void }> = ({ log, href, issue, detailsFailed, busy, loadIssue, onEdit, onLogTime }) => {
  const tooltipId = React.useId();
  const tooltipRef = React.useRef<HTMLDivElement>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [anchor, setAnchor] = React.useState<DOMRect | null>(null);
  const [position, setPosition] = React.useState<{ left: number; top: number } | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);
  const isOpen = Boolean(anchor);
  const isClosed = isClosedIssue(issue?.status?.name);

  React.useEffect(() => {
    if (!isOpen || issue || !log.issueId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError(false);
    loadIssue(log.issueId).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [isOpen, issue, log.issueId, loadIssue]);

  const cancelClose = () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const close = () => {
    cancelClose();
    setAnchor(null);
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(close, 100);
  };
  const show = (event: React.MouseEvent<HTMLDivElement> | React.FocusEvent<HTMLDivElement>) => {
    cancelClose();
    if (!anchor) {
      setPosition(null);
      setAnchor(event.currentTarget.getBoundingClientRect());
    }
  };

  React.useLayoutEffect(() => {
    if (!anchor || !tooltipRef.current) return;
    const { width, height } = tooltipRef.current.getBoundingClientRect();
    const margin = 12;
    const above = anchor.top - height - 8;
    setPosition({
      left: Math.max(margin, Math.min(anchor.left + (anchor.width - width) / 2, window.innerWidth - width - margin)),
      top: Math.max(margin, Math.min(above >= margin ? above : anchor.bottom + 8, window.innerHeight - height - margin))
    });
  }, [anchor, issue, loading, loadError]);

  React.useEffect(() => {
    if (!anchor) return;
    const dismiss = (event: Event) => {
      // Scrolling long comments should not dismiss the details panel.
      if (event.type === 'scroll' && event.target instanceof Node && tooltipRef.current?.contains(event.target)) return;
      close();
    };
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [anchor]);

  React.useEffect(() => () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
  }, []);

  return (
    <div
      onMouseEnter={show}
      onMouseLeave={scheduleClose}
      onFocus={show}
      onBlur={scheduleClose}
      onKeyDown={event => { if (event.key === 'Escape') close(); }}
      data-calendar-log={log.id}
      className="min-w-0 p-1.5 bg-white border border-slate-200/80 rounded-md shadow-xs border-l-2 border-l-teal-500 hover:border-teal-300 transition-colors [overflow-wrap:anywhere]"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="min-w-0 truncate text-[11px] leading-4 font-semibold text-slate-500">{log.project}</span>
        <span className="shrink-0 rounded bg-teal-50 px-1 text-[11px] leading-4 font-bold tabular-nums text-teal-700">{log.hours}h</span>
      </div>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-describedby={anchor ? tooltipId : undefined}
        className={`line-clamp-2 text-xs leading-4 font-semibold text-slate-800 hover:text-teal-700 ${isClosed ? 'line-through hover:line-through' : 'hover:underline'} focus-visible:outline-2 focus-visible:outline-teal-600 rounded`}
        onClick={event => event.stopPropagation()}
      >
        <span className="text-teal-700 font-mono">#{log.issueId}</span>
        {log.issueName && <span> · {log.issueName}</span>}
      </a>
      <div className="flex flex-wrap gap-1 mt-1.5" onClick={event => event.stopPropagation()}>
        {issue?.tracker?.name && <span data-issue-tracker className={`px-1.5 py-0.5 text-[10px] font-semibold border rounded ${trackerTagClass(issue.tracker.name)}`}>{issue.tracker.name}</span>}
        <button type="button" disabled={!log.issueId || busy} aria-label={`Update Status for task #${log.issueId}`} onClick={() => { close(); onEdit(log.issueId, 'status'); }} className={`px-1.5 py-0.5 text-[10px] border rounded hover:brightness-95 cursor-pointer ${statusTagClass(issue?.status?.name)}`}>Status: {issue?.status?.name ?? (detailsFailed ? 'Unavailable' : 'Loading...')}</button>
        <button type="button" disabled={!log.issueId || busy} aria-label={`Update Done % for task #${log.issueId}`} onClick={() => { close(); onEdit(log.issueId, 'done'); }} className="px-1.5 py-0.5 text-[10px] border border-slate-200 rounded text-teal-700 hover:bg-teal-50 cursor-pointer">Done: {issue?.done_ratio !== undefined ? `${issue.done_ratio}%` : detailsFailed ? 'Unavailable' : 'Loading...'}</button>
        <button type="button" disabled={!log.issueId || busy} aria-label={`Edit task #${log.issueId}`} onClick={() => { close(); onEdit(log.issueId, 'edit'); }} className="px-1.5 py-0.5 text-[10px] border border-slate-200 rounded text-slate-600 hover:bg-slate-50 cursor-pointer">Edit</button>
        <button type="button" disabled={!log.issueId || busy} aria-label={`Log time for issue #${log.issueId}`} onClick={() => { close(); onLogTime(); }} className="px-1.5 py-0.5 text-[10px] border border-teal-200 rounded text-teal-700 hover:bg-teal-50 cursor-pointer">Log time</button>
      </div>
      {anchor && createPortal(
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className="fixed z-[99999] w-80 max-w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] overflow-y-auto overscroll-contain border border-slate-400 bg-white text-slate-700 p-2 rounded shadow-xl text-xs leading-tight [overflow-wrap:anywhere]"
          style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }}
        >
          <div className={`mb-3 ${isClosed ? 'line-through' : ''}`}>
            <a href={href} target="_blank" rel="noreferrer" className={`text-blue-700 ${isClosed ? 'hover:line-through' : 'hover:underline'}`}><span className={`inline-block rounded border px-1 ${trackerTagClass(issue?.tracker?.name)}`}>{issue?.tracker?.name || 'Issue'}</span> #{log.issueId}</a>
            {(issue?.subject || log.issueName) && <>: {issue?.subject || log.issueName}</>}
          </div>
          <div><strong>Project:</strong> {issue?.project ? <a href={`${href.replace(/\/issues\/\d+$/, '')}/projects/${issue.project.id}`} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">{issue.project.name}</a> : log.project}</div>
          <div><strong>Status:</strong> {issue?.status?.name && <span className={`inline-block rounded border px-1 ${statusTagClass(issue.status.name)}`}>{issue.status.name}</span>}</div>
          <div><strong>Start date:</strong> {formatIssueDate(issue?.start_date)}</div>
          <div><strong>Due date:</strong> {formatIssueDate(issue?.due_date)}</div>
          <div><strong>Assignee:</strong> {issue?.assigned_to?.name || ''}</div>
          <div><strong>Priority:</strong> {issue?.priority?.name || ''}</div>
          {loading && <div role="status" className="mt-2 text-slate-500">Loading issue details...</div>}
          {loadError && <div role="status" className="mt-2 text-red-700">Unable to load issue details. Hover again to retry.</div>}
          {log.comments && <div className="mt-2 border-t border-slate-200 pt-2 whitespace-pre-wrap"><strong>Comment:</strong> {log.comments}</div>}
        </div>,
        document.body
      )}
    </div>
  );
};

const RedmineCalendarTab: React.FC = () => {
  const [editing, setEditing] = React.useState<{ id: number; mode: TaskEditMode } | null>(null);
  const [logging, setLogging] = React.useState<{ id: number; subject: string; date: string } | null>(null);
  const [calendarRevision, setCalendarRevision] = React.useState(0);
  const [calendarError, setCalendarError] = React.useState('');
  const [updatedIssues, setUpdatedIssues] = React.useState<Record<number, RedmineIssue>>({});
  const [detailErrors, setDetailErrors] = React.useState<Record<number, boolean>>({});
  const issueCache = React.useRef<Record<number, RedmineIssue>>({});
  const pendingIssues = React.useRef(new Map<number, Promise<void>>());
  const loadIssue = React.useCallback((id: number): Promise<void> => {
    if (issueCache.current[id]) return Promise.resolve();
    const pending = pendingIssues.current.get(id);
    if (pending) return pending;
    const request = apiRedmine.getTaskDetails(id).then(response => {
      // A save that completes while the request is pending takes precedence.
      if (issueCache.current[id]) return;
      const issue = response.data.data.issue;
      issueCache.current[id] = issue;
      setUpdatedIssues(previous => ({ ...previous, [id]: issue }));
      setDetailErrors(previous => ({ ...previous, [id]: false }));
    }).catch(error => {
      setDetailErrors(previous => ({ ...previous, [id]: true }));
      throw error;
    }).finally(() => { pendingIssues.current.delete(id); });
    pendingIssues.current.set(id, request);
    return request;
  }, []);
  const [notice, setNotice] = React.useState('');
  const today = new Date();
  const [currentMonth, setCurrentMonth] = React.useState<number>(today.getMonth() + 1);
  const [currentYear, setCurrentYear] = React.useState<number>(today.getFullYear());

  const [monthData, setMonthData] = React.useState<Record<string, MonthlyStatusPayload>>({});
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [bulkProgress, setBulkProgress] = React.useState<{ completed: number; total: number } | null>(null);
  const bulkRunning = React.useRef(false);
  const [bulkProblems, setBulkProblems] = React.useState<string[]>([]);
  const [bulkTasks, setBulkTasks] = React.useState<BulkTask[]>([]);
  const [bulkMonthLabel, setBulkMonthLabel] = React.useState('');
  const processedTasks = bulkTasks.filter(task => task.state !== 'waiting' && task.state !== 'processing').length;
  const bulkPercent = bulkTasks.length ? Math.round(processedTasks / bulkTasks.length * 100) : 0;
  const updateBulkTask = (id: number, state: BulkTaskState, message?: string) => {
    setBulkTasks(previous => previous.map(task => task.id === id ? { ...task, state, message } : task));
  };
  const issueIds = React.useMemo(() => {
    const prefix = `${currentYear}-${String(currentMonth).padStart(2, '0')}-`;
    return [...new Set(Object.entries(monthData).filter(([date]) => date.startsWith(prefix)).flatMap(([, day]) => day.logs.map(log => log.issueId)).filter(id => id > 0))];
  }, [monthData, currentMonth, currentYear]);

  React.useEffect(() => {
    let active = true;
    let next = 0;
    const worker = async () => {
      while (active && next < issueIds.length) {
        const id = issueIds[next++];
        try { await loadIssue(id); } catch { /* Display the failure on the card. */ }
      }
    };
    void Promise.all(Array.from({ length: Math.min(4, issueIds.length) }, worker));
    return () => { active = false; };
  }, [issueIds, loadIssue]);

  const resolveMonth = async () => {
    if (bulkRunning.current || isLoading || editing || logging || !issueIds.length) return;
    bulkRunning.current = true;
    setBulkProblems([]);
    setNotice('');
    setBulkProgress({ completed: 0, total: issueIds.length });
    setBulkMonthLabel(`${monthName} ${currentYear}`);
    setBulkTasks(issueIds.map(id => {
      const day = Object.values(monthData).find(day => day.logs.some(log => log.issueId === id));
      const log = day?.logs.find(log => log.issueId === id);
      return {
        id,
        subject: issueCache.current[id]?.subject || log?.issueName || '',
        href: day?.redmineUrl ? `${day.redmineUrl.replace(/\/$/, '')}/issues/${id}` : '#',
        state: 'waiting'
      };
    }));
    let updated = 0;
    let skipped = 0;
    const problems: string[] = [];
    try {
      for (const [index, id] of issueIds.entries()) {
        updateBulkTask(id, 'processing');
        try {
          await pendingIssues.current.get(id)?.catch(() => {});
          const result = await resolveCalendarIssue(id);
          if (result.updated) updated++; else skipped++;
          if (result.issue) {
            issueCache.current[id] = result.issue;
            setUpdatedIssues(previous => ({ ...previous, [id]: result.issue! }));
            setDetailErrors(previous => ({ ...previous, [id]: false }));
          } else {
            delete issueCache.current[id];
            setUpdatedIssues(previous => { const next = { ...previous }; delete next[id]; return next; });
            setDetailErrors(previous => ({ ...previous, [id]: true }));
          }
          if (result.warning) problems.push(`#${id}: ${result.warning}`);
          updateBulkTask(id, result.warning ? 'warning' : result.updated ? 'updated' : 'skipped', result.warning);
        } catch (error: any) {
          const message = error.response?.data?.message || error.message || 'Unable to update issue.';
          problems.push(`#${id}: ${message}`);
          updateBulkTask(id, 'failed', message);
        }
        setBulkProgress({ completed: index + 1, total: issueIds.length });
      }
      setNotice(`${monthName} ${currentYear}: ${updated} updated, ${skipped} already Resolved / 100%, ${problems.length} issue(s) need attention.`);
      setBulkProblems(problems);
    } finally {
      bulkRunning.current = false;
      setBulkProgress(null);
    }
  };

  const monthNamesList = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const baseYear = today.getFullYear();
  const yearsList = Array.from({ length: 7 }, (_, i) => baseYear - 2 + i); // Từ năm ngoái -2 đến năm tới +4

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  const handleToday = () => {
    setCurrentMonth(today.getMonth() + 1);
    setCurrentYear(today.getFullYear());
  };

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const firstDayOfMonth = new Date(currentYear, currentMonth - 1, 1).getDay();
  const startOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  const calculateMaxWorkingHours = () => {
    let workingDays = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const dayOfWeek = new Date(currentYear, currentMonth - 1, day).getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        workingDays++;
      }
    }
    return workingDays * 8;
  };

  const maxHours = calculateMaxWorkingHours();
  const totalLogged = Object.values(monthData).reduce((sum, day) => sum + Number(day.totalHours || 0), 0);
  const progressPercentage = Math.min((totalLogged / maxHours) * 100, 100);

  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const monthName = new Date(currentYear, currentMonth - 1, 1).toLocaleString('en-US', { month: 'long' });

  React.useEffect(() => {
    let isMounted = true;
    const fetchCalendarData = async () => {
      setIsLoading(true);
      setCalendarError('');
      try {
        const response = await apiRedmine.getMonthlyStatus(currentMonth, currentYear);
        if (!isMounted) return;
        if (response.data && Object.keys(response.data).length > 0) {
          setMonthData(response.data);
        } else {
          setMonthData({});
        }
      } catch (error) {
        if (isMounted) {
          setMonthData({});
          setCalendarError('Unable to reload calendar data.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    fetchCalendarData();
    return () => { isMounted = false; };
  }, [currentMonth, currentYear, calendarRevision]);

  return (
    <div className="space-y-3">
      {notice && <p role="status" className="text-xs text-emerald-700">{notice}</p>}
      {calendarError && <p role="alert" className="text-xs text-red-700">{calendarError} <button type="button" onClick={() => setCalendarRevision(value => value + 1)} className="underline cursor-pointer">Retry</button></p>}
      {bulkProblems.length > 0 && <div role="alert" className="text-xs text-red-700 space-y-1">{bulkProblems.map(problem => <p key={problem}>{problem}</p>)}</div>}
      {logging && <RedmineLogTimeModal issueId={logging.id} subject={logging.subject} date={logging.date} onClose={() => setLogging(null)} onSaved={() => {
        setNotice(`Time logged successfully for issue #${logging.id}.`);
        setCalendarRevision(value => value + 1);
      }} />}
      {editing && <RedmineTaskModal key={`${editing.id}-${editing.mode}`} issueId={editing.id} mode={editing.mode} onClose={() => setEditing(null)} onSaved={(issue, refreshRequired) => {
        if (refreshRequired) {
          delete issueCache.current[issue.id];
          setUpdatedIssues(previous => { const next = { ...previous }; delete next[issue.id]; return next; });
          void loadIssue(issue.id).catch(() => {});
        } else {
          issueCache.current[issue.id] = issue;
          setUpdatedIssues(previous => ({ ...previous, [issue.id]: issue }));
        }
        if (issue.subject) setMonthData(previous => Object.fromEntries(Object.entries(previous).map(([date, day]) => [date, { ...day, logs: day.logs.map(log => log.issueId === issue.id ? { ...log, issueName: issue.subject!, project: issue.project?.name || log.project } : log) }])));
        setNotice(refreshRequired ? `Task #${issue.id} updated. Reopen it to refresh its details.` : `Task #${issue.id} updated successfully.`);
      }} />}


      {/* CALENDAR CONTROLS & PROGRESS */}
      <div className="flex flex-col xl:flex-row items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button disabled={!!bulkProgress} aria-label="Previous month" onClick={handlePrevMonth} className="px-3 py-1 text-xs font-bold bg-white rounded-lg border border-slate-200 cursor-pointer shadow-xs hover:bg-slate-50">❮</button>
          <span className="px-4 text-sm font-bold text-slate-700 min-w-[140px] text-center">{monthName}, {currentYear}</span>
          <button disabled={!!bulkProgress} aria-label="Next month" onClick={handleNextMonth} className="px-3 py-1 text-xs font-bold bg-white rounded-lg border border-slate-200 cursor-pointer shadow-xs hover:bg-slate-50">❯</button>
        </div>

        <div className="flex-1 max-w-md w-full space-y-1.5 px-4 hidden md:block">
          <div className="flex justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Monthly Progress:</span>
            <span className="text-slate-800 font-mono">{totalLogged.toFixed(1)} / {maxHours}h</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-500 ${progressPercentage >= 100 ? 'bg-emerald-500' : progressPercentage > 50 ? 'bg-teal-500' : 'bg-amber-400'}`}
              style={{ width: `${progressPercentage}%` }}
            ></div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <select
            disabled={!!bulkProgress} aria-label="Calendar month"
            value={currentMonth}
            onChange={(e) => setCurrentMonth(Number(e.target.value))}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-teal-500 cursor-pointer shadow-xs transition-colors hover:border-slate-300"
          >
            {monthNamesList.map((m, idx) => (
              <option key={m} value={idx + 1}>{m}</option>
            ))}
          </select>

          <select
            disabled={!!bulkProgress} aria-label="Calendar year"
            value={currentYear}
            onChange={(e) => setCurrentYear(Number(e.target.value))}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-teal-500 cursor-pointer shadow-xs transition-colors hover:border-slate-300"
          >
            {yearsList.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <button disabled={!!bulkProgress} onClick={handleToday} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer transition-colors">
            Today
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={resolveMonth} disabled={isLoading || !!bulkProgress || !!editing || !!logging || !issueIds.length} className="px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
          {bulkProgress ? `Updating ${bulkProgress.completed}/${bulkProgress.total}...` : 'Resolve month issues · Done 100%'}
        </button>
        <span className="text-xs text-slate-500">{issueIds.length} unique issue(s) in {monthName} {currentYear}. Issues already Resolved and 100% are skipped.</span>
      </div>
      {bulkTasks.length > 0 && <section aria-label="Issue update queue" className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <h3 className="font-semibold text-slate-800">Issue updates · {bulkMonthLabel}</h3>
          <span role="status" className="font-semibold tabular-nums text-teal-700">{processedTasks}/{bulkTasks.length} processed · {bulkPercent}%</span>
        </div>
        <div role="progressbar" aria-label="Issue update progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={bulkPercent} aria-valuetext={`${processedTasks} of ${bulkTasks.length} issues processed`} className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-teal-600 transition-[width] duration-200" style={{ width: `${bulkPercent}%` }} />
        </div>
        <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
          {bulkTasks.map(task => <li key={task.id} data-bulk-issue={task.id} data-state={task.state} className="flex items-start justify-between gap-3 py-2 text-xs">
            <div className="min-w-0">
              <a href={task.href} target="_blank" rel="noreferrer" className="text-slate-700 hover:text-teal-700 hover:underline [overflow-wrap:anywhere]">#{task.id}{task.subject && ` · ${task.subject}`}</a>
              {task.message && <p className="mt-1 text-red-700 [overflow-wrap:anywhere]">{task.message}</p>}
            </div>
            <span className={`shrink-0 inline-flex items-center gap-1.5 ${task.state === 'failed' || task.state === 'warning' ? 'text-red-700' : task.state === 'waiting' ? 'text-slate-500' : 'text-teal-700'}`}>
              {task.state === 'processing' && <span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-teal-200 border-t-teal-700" />}
              {bulkStateLabels[task.state]}
            </span>
          </li>)}
        </ul>
      </section>}
      <p className="xl:hidden text-[11px] text-slate-500">Scroll horizontally to view the full week. Hover over an entry for full details and comments.</p>
      <div className="overflow-x-auto rounded-2xl border border-slate-200" role="region" aria-label="Monthly time log calendar" tabIndex={0}>
      <div className="min-w-[980px]">
      <div className="grid grid-cols-7 text-center border-b border-slate-100 bg-slate-50 py-2">
        {weekdays.map(day => (
          <div key={day} className="text-xs font-bold text-slate-500 uppercase tracking-wider">{day}</div>
        ))}
      </div>

      <div
        className="relative grid grid-cols-7 auto-rows-[minmax(200px,auto)] gap-px bg-slate-200"
      >

        {isLoading && (
          <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-2xl">
            <div className="text-sm font-bold text-slate-500 animate-pulse">Loading calendar data...</div>
          </div>
        )}

        {Array.from({ length: startOffset }).map((_, i) => (
          <div key={`empty-${i}`} aria-hidden="true" className="bg-slate-50"></div>
        ))}

        {Array.from({ length: daysInMonth }).map((_, i) => {
          const dayNum = i + 1;
          const dateString = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const dayData = monthData[dateString];

          const isToday = dayNum === today.getDate() && currentMonth === today.getMonth() + 1 && currentYear === today.getFullYear();
          const isWeekend = new Date(currentYear, currentMonth - 1, dayNum).getDay() % 6 === 0;
          const hasLogs = dayData?.logs && dayData.logs.length > 0;
          const redmineBaseUrl = dayData?.redmineUrl ? `${dayData.redmineUrl}/issues` : '#';

          return (
            <div
              key={dateString}
              aria-label={`${monthName} ${dayNum}, ${currentYear}`}
              aria-current={isToday ? 'date' : undefined}
              className={`min-w-0 p-2 flex flex-col gap-2 relative
                ${isToday ? 'ring-2 ring-inset ring-teal-500' : ''}
                ${dayData
                  ? (dayData.isFull ? 'bg-emerald-50/60 border-emerald-200' : 'bg-rose-50/40 border-rose-200')
                  : isWeekend ? 'bg-slate-50' : 'bg-white'
                }`}
            >
              <div className="flex justify-between items-center shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${isToday ? 'bg-teal-600 text-white' : 'text-slate-700'}`}>{dayNum}</span>
                  {isToday && <span className="text-[10px] font-bold text-teal-700">Today</span>}
                </div>
                {dayData && (
                  <span className={`text-[10px] px-1.5 py-0.5 font-bold rounded-md shadow-xs
                    ${dayData.isFull ? 'bg-emerald-600 text-white' : 'bg-rose-500 text-white'}`}
                  >
                    {(Math.floor(Number(dayData.totalHours) * 10) / 10).toFixed(1)}h
                  </span>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                {hasLogs && dayData.logs.map(log => (
                  <CalendarLogCard key={log.id} log={log} href={`${redmineBaseUrl}/${log.issueId}`} issue={updatedIssues[log.issueId]} detailsFailed={!!detailErrors[log.issueId]} busy={!!bulkProgress || !!logging || !!editing} loadIssue={loadIssue} onEdit={(id, mode) => setEditing({ id, mode })} onLogTime={() => setLogging({ id: log.issueId, subject: updatedIssues[log.issueId]?.subject || log.issueName, date: dateString })} />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      </div>
      </div>

    </div>
  );
};

export default RedmineCalendarTab;
