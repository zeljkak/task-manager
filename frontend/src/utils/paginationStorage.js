export function createMaxPageStorage(storageKey, label = "page count") {
  const readSavedMaxPage = (filterKey) => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return 1;

      const parsed = JSON.parse(raw);
      if (!parsed || parsed.filterKey !== filterKey) return 1;

      const maxPage = parseInt(parsed.maxPage, 10);
      return Number.isFinite(maxPage) && maxPage > 1 ? maxPage : 1;
    } catch (err) {
      console.warn(`Failed to read saved ${label}:`, err);
      return 1;
    }
  };

  const writeSavedMaxPage = (filterKey, maxPage) => {
    try {
      const existing = readSavedMaxPage(filterKey);
      const nextMaxPage = Math.max(existing, maxPage);
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ filterKey, maxPage: nextMaxPage })
      );
    } catch (err) {
      console.warn(`Failed to save ${label}:`, err);
    }
  };

  const clearSavedMaxPage = () => {
    try {
      sessionStorage.removeItem(storageKey);
    } catch (err) {
      console.warn(`Failed to clear saved ${label}:`, err);
    }
  };

  return {
    readSavedMaxPage,
    writeSavedMaxPage,
    clearSavedMaxPage,
  };
}