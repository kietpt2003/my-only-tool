import React from 'react';
import { observer } from 'mobx-react-lite';

import { isSubTaskTrackerName } from '@/constants/redmine';
import { apiRedmine } from '@/services/apiRedmine';
import { useStore } from '@/store';
import DraftItem from './DraftItem';
import QuickDraftDatePicker, { defaultDraftDate, isWeekendDate } from './QuickDraftDatePicker';

function QuickDrafts() {
  const {
    draftStore: {
      addDraft,
      loadDraftsFromServer,
      deleteDraft,
      filteredDrafts,
      searchDraftQuery,
      setSearchDraftQuery,
      trackers,
      trackerMap,
      loadQuickDraftTrackers,
      // 👉 Lấy thêm dữ liệu Activity từ Store
      activities,
      activityMap,
      loadActivities,
    },
    redmineUserStore: {
      setShowLoginModal
    }
  } = useStore();

  const [draftSubject, setDraftSubject] = React.useState('');
  const [draftHours, setDraftHours] = React.useState('');
  const [draftActivity, setDraftActivity] = React.useState('');
  const [draftTracker, setDraftTracker] = React.useState('5');
  const [draftEpicType, setDraftEpicType] = React.useState('');
  const [epicTypeOptions, setEpicTypeOptions] = React.useState<Array<{ id: string; name: string }>>([]);
  const [isLoadingEpicTypes, setIsLoadingEpicTypes] = React.useState(true);
  const [epicTypesError, setEpicTypesError] = React.useState('');
  const [optionsReload, setOptionsReload] = React.useState(0);
  const [isSaving, setIsSaving] = React.useState(false);
  const [draftDate, setDraftDate] = React.useState(defaultDraftDate);
  const [allowWeekends, setAllowWeekends] = React.useState(false);
  const [validationError, setValidationError] = React.useState('');

  const isEpicTypeRequired = !isSubTaskTrackerName(trackerMap[draftTracker] || '');

  const handleAddDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setValidationError('');
    if (isEpicTypeRequired && (isLoadingEpicTypes || !epicTypeOptions.some(option => option.id === draftEpicType))) {
      setValidationError('Please select an Epic Type.');
      return;
    }
    if (!draftSubject.trim() || !draftHours || !draftActivity || !draftDate) {
      setValidationError('Please enter a description, hours, activity and date.');
      return;
    }

    const hours = Number(draftHours);
    const minutes = hours * 60;
    if (!Number.isFinite(minutes) || minutes < 3 || Math.abs(minutes - Math.round(minutes / 3) * 3) > 1e-8) {
      setValidationError('Hours must be a multiple of 3 minutes (0.05h). For example: 0.25h, 0.5h or 1h.');
      return;
    }
    if (!allowWeekends && isWeekendDate(draftDate)) {
      setValidationError('Choose a weekday or enable Saturday & Sunday.');
      return;
    }

    setIsSaving(true);
    const saved = await addDraft({
      subject: draftSubject,
      hours,
      trackerId: draftTracker,
      ...(isEpicTypeRequired ? { epicType: draftEpicType } : {}),
      activityId: draftActivity,
      spentOn: draftDate
    });

    setIsSaving(false);
    if (saved) {
      setDraftSubject('');
      setDraftHours('');
    }
  };

  React.useEffect(() => {
    loadDraftsFromServer();
    loadQuickDraftTrackers();
    loadActivities();
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    setDraftEpicType('');
    setEpicTypeOptions([]);
    setIsLoadingEpicTypes(true);
    setEpicTypesError('');
    if (!isEpicTypeRequired) {
      setIsLoadingEpicTypes(false);
      return () => controller.abort();
    }
    apiRedmine.getQuickDraftOptions(draftTracker, controller.signal)
      .then(response => {
        if (controller.signal.aborted) return;
        const options = response.data.data.customFields['Epic Type']?.options || [];
        setEpicTypeOptions(options);
        if (!options.length && isEpicTypeRequired) setEpicTypesError('No Epic Type options available for this tracker.');
      })
      .catch(() => {
        if (!controller.signal.aborted && isEpicTypeRequired) setEpicTypesError('Unable to load Epic Types. Please retry.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingEpicTypes(false);
      });
    return () => controller.abort();
  }, [draftTracker, isEpicTypeRequired, optionsReload]);

  return (
    <aside className="xl:col-span-1 space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex justify-between items-center pb-2 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <span>📝</span> Quick Drafts
          </h3>
          <span className="bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full text-xs font-bold">
            {filteredDrafts.length}
          </span>
        </div>

        {/* Form tạo nháp nhanh */}
        <form onSubmit={handleAddDraft} className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
          <input
            type="text"
            placeholder="Task description (e.g., Log task...)"
            value={draftSubject}
            onChange={e => setDraftSubject(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-teal-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={draftTracker}
              onChange={e => setDraftTracker(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white outline-none cursor-pointer"
            >
              {trackers.length === 0 ? (
                <option value="5">Task</option>
              ) : (
                trackers.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))
              )}
            </select>
            <select
              value={draftActivity}
              onChange={e => setDraftActivity(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white outline-none cursor-pointer"
            >
              <option value="">-- Activity --</option>
              {activities.map(act => (
                <option key={act.id} value={act.id}>{act.name}</option>
              ))}
            </select>
          </div>
          {isEpicTypeRequired && <div className="space-y-1">
            <label htmlFor="draft-epic-type" className="text-xs font-bold text-slate-700">Epic Type {isEpicTypeRequired && <span className="text-red-500" aria-hidden="true">*</span>}</label>
            <select
              id="draft-epic-type"
              required={isEpicTypeRequired}
              disabled={isLoadingEpicTypes || isSaving}
              value={draftEpicType}
              onChange={event => { setDraftEpicType(event.target.value); setValidationError(''); }}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white outline-none cursor-pointer disabled:opacity-50"
            >
              <option value="">{isLoadingEpicTypes ? 'Loading Epic Types...' : '-- Select Epic Type --'}</option>
              {epicTypeOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
            {epicTypesError && <p role="alert" className="text-xs text-rose-600">{epicTypesError} <button type="button" onClick={() => setOptionsReload(value => value + 1)} className="underline cursor-pointer">Retry</button></p>}
          </div>}
          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Hours"
              aria-label="Draft hours"
              aria-describedby="draft-hours-help"
              required
              step="0.05"
              min="0.05"
              value={draftHours}
              onChange={e => setDraftHours(e.target.value)}
              className="w-20 px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-teal-500"
            />
            <QuickDraftDatePicker value={draftDate} allowWeekends={allowWeekends} onChange={value => { setDraftDate(value); setValidationError(''); }} />
            <button disabled={isSaving || (isEpicTypeRequired && (isLoadingEpicTypes || !draftEpicType))} type="submit" className="px-3 py-1.5 bg-teal-600 text-white font-bold rounded-lg text-xs hover:bg-teal-700 transition-all cursor-pointer">
              Add
            </button>
          </div>
          <p id="draft-hours-help" className="text-[10px] leading-relaxed text-slate-500">3-minute steps (0.05h). 1 hour = 60 minutes.</p>
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={allowWeekends}
              onChange={event => {
                const enabled = event.target.checked;
                setAllowWeekends(enabled);
                if (!enabled && draftDate && isWeekendDate(draftDate)) {
                  setDraftDate('');
                  setValidationError('Weekend selection cleared. Please choose a weekday.');
                } else setValidationError('');
              }}
              className="w-4 h-4 accent-teal-600 cursor-pointer"
            />
            Allow Saturday & Sunday
          </label>
          {validationError && <p role="alert" className="text-xs leading-relaxed text-rose-600">{validationError}</p>}
        </form>

        <input
          type="text"
          placeholder="🔍 Filter drafts below..."
          value={searchDraftQuery}
          onChange={e => setSearchDraftQuery(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-teal-500"
        />

        <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
          {filteredDrafts.length === 0 ? (
            <div className="text-center text-xs text-slate-400 py-6 italic">No draft data found</div>
          ) : (
            filteredDrafts.map(draft => (
              <DraftItem
                key={draft._id}
                item={draft}
                searchQuery={searchDraftQuery}
                onPress={() => deleteDraft(draft._id)}
              />
            ))
          )}
        </div>
      </div>

      {/* PREFERENCES CARD */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-100 flex items-center gap-1.5">
          <span>⚙️</span> Preferences
        </h3>
        <button
          onClick={() => setShowLoginModal(true)}
          className="w-full py-2.5 bg-slate-50 border border-slate-200 text-slate-700 font-semibold rounded-xl text-xs hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition-all cursor-pointer"
        >
          🔑 Update Redmine Login
        </button>
      </div>
    </aside>
  )
}

export default observer(QuickDrafts);
