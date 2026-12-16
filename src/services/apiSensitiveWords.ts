import axiosClient from './axiosClient';

export interface SensitiveWord { _id: string; word: string }
export const apiSensitiveWords = {
  list: () => axiosClient.get<{ words: SensitiveWord[]; canManage: boolean }>('/api/sensitive-words'),
  create: (word: string) => axiosClient.post<SensitiveWord>('/api/sensitive-words', { word }),
  update: (id: string, word: string) => axiosClient.patch<SensitiveWord>(`/api/sensitive-words/${encodeURIComponent(id)}`, { word }),
  remove: (id: string) => axiosClient.delete(`/api/sensitive-words/${encodeURIComponent(id)}`)
};
