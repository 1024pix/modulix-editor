export default class UserPreferences {
  static localStorageKey = 'modulix-preferences';

  static defaults = {
    hideUuidIds: true,
  };

  static load() {
    const preferencesAsString = window.localStorage.getItem(
      this.localStorageKey,
    );
    try {
      const preferences = JSON.parse(preferencesAsString);
      const isObject = typeof preferences === 'object' && preferences !== null;
      return { ...this.defaults, ...(isObject ? preferences : {}) };
    } catch {
      this.delete();
      return { ...this.defaults };
    }
  }

  static save(preferences) {
    const preferencesAsString = JSON.stringify(preferences);
    window.localStorage.setItem(this.localStorageKey, preferencesAsString);
  }

  static delete() {
    window.localStorage.removeItem(this.localStorageKey);
  }
}
