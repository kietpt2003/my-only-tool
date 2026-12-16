import React from 'react';
import { observer } from 'mobx-react-lite';
import { useStore } from '@/store';
import { SensitiveWord } from '@/services/apiSensitiveWords';

const SensitiveWordsManager = observer(() => {
  const { sensitiveWordsStore: store } = useStore();
  const [editing, setEditing] = React.useState<SensitiveWord | null>(null);
  const [word, setWord] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [deleting, setDeleting] = React.useState<string | null>(null);
  React.useEffect(() => { void store.fetchWords(); }, [store]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !word.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await store.saveWord(word, editing?._id);
      setNotice(editing ? 'Sensitive word updated.' : 'Sensitive word added.');
      setWord(''); setEditing(null);
    } catch (error: any) { setError(error.response?.data?.message || 'Unable to save sensitive word.'); }
    finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await store.deleteWord(id);
      if (editing?._id === id) { setEditing(null); setWord(''); }
      setDeleting(null); setNotice('Sensitive word deleted.');
    } catch (error: any) { setError(error.response?.data?.message || 'Unable to delete sensitive word.'); }
    finally { setBusy(false); }
  };
  return <section aria-label="Chat sensitive words" className="rounded-2xl border border-rose-100 bg-white p-5 shadow-xs space-y-4">
    <div className="flex items-center justify-between gap-3">
      <h4 className="text-lg font-bold text-rose-700">Chat sensitive words{store.hasLoaded ? ` (${store.words.length})` : ''}</h4>
      <button type="button" disabled={store.isLoading || busy} onClick={() => store.fetchWords()} className="text-xs font-bold text-teal-700 disabled:opacity-50 cursor-pointer">{store.isLoading ? 'Loading...' : 'Refresh words'}</button>
    </div>
    <p className="text-sm text-slate-500">Vietnamese and English defaults are added automatically once. Words and phrases are hidden in chat messages, replies and notifications, ignoring letter case. Only super admins can manage this shared list; edited or deleted defaults are not restored automatically.</p>
    {(error || store.error) && <p role="alert" className="text-sm text-red-700">{error || store.error}</p>}
    {notice && <p role="status" className="text-sm text-teal-700">{notice}</p>}
    {store.canManage && <form onSubmit={save} className="flex flex-wrap items-end gap-2">
      <label className="flex-1 min-w-48 text-xs font-semibold text-slate-600">{editing ? 'Edit sensitive word' : 'New sensitive word'}
        <input aria-label="Sensitive word" value={word} onChange={event => setWord(event.target.value)} maxLength={120} required disabled={busy || store.isLoading} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
      </label>
      <button type="submit" disabled={busy || store.isLoading || !word.trim()} className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white disabled:opacity-50 cursor-pointer">{busy ? 'Saving...' : editing ? 'Save word' : 'Add word'}</button>
      {editing && <button type="button" disabled={busy} onClick={() => { setEditing(null); setWord(''); }} className="px-3 py-2 text-sm cursor-pointer">Cancel edit</button>}
    </form>}
    {!store.isLoading && store.hasLoaded && !store.words.length && <p className="text-sm text-slate-500">No sensitive words configured.</p>}
    <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
      {store.words.map(item => <li key={item._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span className="break-all">{item.word}</span>
        {store.canManage && <div className="flex items-center gap-2">
          <button type="button" aria-label={`Edit sensitive word ${item.word}`} disabled={busy || store.isLoading} onClick={() => { setEditing(item); setWord(item.word); setError(''); setNotice(''); }} className="text-teal-700 disabled:opacity-50 cursor-pointer">Edit</button>
          {deleting === item._id ? <>
            <span className="text-xs text-slate-500">Delete this word?</span>
            <button type="button" disabled={busy || store.isLoading} onClick={() => remove(item._id)} className="text-red-700 disabled:opacity-50 cursor-pointer">Confirm delete</button>
            <button type="button" disabled={busy} onClick={() => setDeleting(null)} className="text-slate-500 cursor-pointer">Cancel delete</button>
          </> : <button type="button" aria-label={`Delete sensitive word ${item.word}`} disabled={busy || store.isLoading} onClick={() => setDeleting(item._id)} className="text-red-700 disabled:opacity-50 cursor-pointer">Delete</button>}
        </div>}
      </li>)}
    </ul>
  </section>;
});

export default SensitiveWordsManager;
