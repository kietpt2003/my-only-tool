import { AuthStore } from './AuthStore';
import { ChatStore } from './ChatStore';
import { DraftStore } from './DraftStore';
import { LanguagesStore } from './LanguagesStore';
import { OrderStore } from './OrderStore';
import { RedmineUserStore } from './RedmineUserStore';
import { SensitiveWordsStore } from './SensitiveWordsStore';

export class RootStore {
  authStore: AuthStore;
  languagesStore: LanguagesStore;
  draftStore: DraftStore;
  redmineUserStore: RedmineUserStore;
  chatStore: ChatStore;
  orderStore: OrderStore;
  sensitiveWordsStore: SensitiveWordsStore;

  constructor() {
    this.authStore = new AuthStore();
    this.languagesStore = new LanguagesStore();
    this.draftStore = new DraftStore();
    this.redmineUserStore = new RedmineUserStore();
    this.chatStore = new ChatStore();
    this.orderStore = new OrderStore();
    this.sensitiveWordsStore = new SensitiveWordsStore();
  }
}

// Khởi tạo một bản thể duy nhất (Singleton) của RootStore
export const rootStore = new RootStore();
