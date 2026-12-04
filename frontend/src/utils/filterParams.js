export function parseSearchParamsToFilters(
  searchParams,
  defaultFilters,
  { intKeys = [], customParsers = {} } = {}
) {
  const current = { ...defaultFilters };

  for (const key of Object.keys(defaultFilters)) {
    if (!searchParams.has(key)) continue;

    const rawVal = searchParams.get(key);

    if (typeof customParsers[key] === "function") {
      current[key] = customParsers[key](rawVal);
    } else if (intKeys.includes(key) && rawVal !== "" && !isNaN(rawVal)) {
      current[key] = parseInt(rawVal, 10);
    } else if (rawVal === "true" || rawVal === "false") {
      current[key] = rawVal === "true";
    } else {
      current[key] = rawVal;
    }
  }

  return current;
}