export function buildUpdatedSearchParams(prevParams, updates) {
  const newParams = new URLSearchParams(prevParams);

  Object.entries(updates).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      newParams.set(key, String(val));
    } else {
      newParams.delete(key);
    }
  });

  return newParams;
}