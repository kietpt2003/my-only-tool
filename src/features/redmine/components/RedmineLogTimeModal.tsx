import React from 'react';
import { isAxiosError } from 'axios';
import { apiRedmine, RedmineActivity } from '@/services/apiRedmine';
import { TaskDialog } from './RedmineTaskModal';

export default function RedmineLogTimeModal({ issueId, subject, date, onClose, onSaved }: {
  issueId: number; subject: string; date: string; onClose: () => void; onSaved: () => void;
}) {
  const prefix = React.useId();
  const [spentOn, setSpentOn] = React.useState(date);
  const [hours, setHours] = React.useState('');
  const [activity, setActivity] = React.useState('');
  const [comments, setComments] = React.useState('');
  const [activities, setActivities] = React.useState<RedmineActivity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const [error, setError] = React.useState('');
  const [retry, setRetry] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const submitting = React.useRef(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true); setLoadError('');
    apiRedmine.getActivities().then(response => {
      if (active) setActivities(response.data.activities);
    }).catch(() => {
      if (active) setLoadError('Unable to load activities.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting.current || loading || loadError) return;
    const value = Number(hours);
    if (!spentOn || !activities.some(item => String(item.id) === activity) || !Number.isFinite(value) || value <= 0 || value > 24) {
      setError('Enter a date, an activity, and hours greater than 0 and at most 24.');
      return;
    }
    submitting.current = true;
    setSaving(true); setError('');
    try {
      await apiRedmine.logTime({ issue_id: issueId, hours: value, spent_on: spentOn, activity_id: activity, comments });
    } catch (error) {
      setError(isAxiosError(error) ? error.response?.data?.message || 'Unable to log time. Please try again.' : 'Unable to log time. Please try again.');
      submitting.current = false;
      setSaving(false);
      return;
    }
    onSaved();
    onClose();
  };

  const inputClass = 'w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-sm';
  return <TaskDialog title={`Log time #${issueId}`} onClose={onClose} busy={saving}>
    <p className="mb-4 text-sm text-slate-600">{subject}</p>
    <form onSubmit={save} className="space-y-4">
      <fieldset disabled={saving} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor={`${prefix}-date`}>Date</label><input id={`${prefix}-date`} type="date" required value={spentOn} onChange={event => setSpentOn(event.target.value)} className={inputClass} /></div>
          <div><label htmlFor={`${prefix}-hours`}>Hours</label><input id={`${prefix}-hours`} type="number" min="0.01" max="24" step="0.01" required autoFocus value={hours} onChange={event => setHours(event.target.value)} className={inputClass} /></div>
        </div>
        <div><label htmlFor={`${prefix}-activity`}>Activity</label><select id={`${prefix}-activity`} required disabled={loading || !!loadError} value={activity} onChange={event => setActivity(event.target.value)} className={inputClass}>
          <option value="">{loading ? 'Loading activities...' : '-- Select an activity --'}</option>
          {activities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></div>
        <div><label htmlFor={`${prefix}-comments`}>Comment (Optional)</label><input id={`${prefix}-comments`} type="text" value={comments} onChange={event => setComments(event.target.value)} className={inputClass} /></div>
      </fieldset>
      {loadError && <p role="alert" className="text-sm text-rose-600">{loadError} <button type="button" onClick={() => setRetry(value => value + 1)} className="underline cursor-pointer">Retry</button></p>}
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={saving} onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-lg text-sm cursor-pointer">Cancel</button>
        <button type="submit" disabled={saving || loading || !!loadError || !activities.length} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold text-sm disabled:opacity-50 cursor-pointer">{saving ? 'Saving...' : 'Save Log Time'}</button>
      </div>
    </form>
  </TaskDialog>;
}
