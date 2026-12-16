import { makeAutoObservable, runInAction } from 'mobx';
import { apiSensitiveWords, SensitiveWord } from '@/services/apiSensitiveWords';

export class SensitiveWordsStore {
  words: SensitiveWord[] = [];
  canManage = false;
  hasLoaded = false;
  isLoading = false;
  error = '';
  request: Promise<void> | null = null;
  revision = 0;

  constructor() { makeAutoObservable(this, { request: false }); }

  fetchWords = () => {
    if (this.request) return this.request;
    this.isLoading = true;
    this.error = '';
    const revision = this.revision;
    this.request = apiSensitiveWords.list().then(response => {
      runInAction(() => {
        if (revision !== this.revision) return;
        this.words = response.data.words;
        this.canManage = response.data.canManage;
        this.hasLoaded = true;
      });
    }).catch(() => {
      runInAction(() => { this.error = 'Unable to load sensitive words. Please retry.'; });
    }).finally(() => {
      runInAction(() => { this.isLoading = false; });
      this.request = null;
    });
    return this.request;
  };

  saveWord = async (word: string, id?: string) => {
    const response = id ? await apiSensitiveWords.update(id, word) : await apiSensitiveWords.create(word);
    runInAction(() => {
      this.revision++;
      this.words = [...this.words.filter(item => item._id !== response.data._id), response.data].sort((a, b) => a.word.localeCompare(b.word));
    });
  };

  deleteWord = async (id: string) => {
    await apiSensitiveWords.remove(id);
    runInAction(() => {
      this.revision++;
      this.words = this.words.filter(word => word._id !== id);
    });
  };
}
