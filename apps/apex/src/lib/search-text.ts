const APOSTROPHES = "'\u2018\u2019\u02bc\uff07";
const APOSTROPHE_CLASS = `[${APOSTROPHES}]`;
const APOSTROPHE_PATTERN = new RegExp(`[${APOSTROPHES}]`, "g");

export function escapeSearchRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function searchHighlightRegex(value: string) {
  const equivalentPattern = escapeSearchRegex(value).replace(
    APOSTROPHE_PATTERN,
    APOSTROPHE_CLASS
  );
  return new RegExp(`(${equivalentPattern})`, "ig");
}

export function equivalentSearchText(left: string, right: string) {
  const normalize = (value: string) =>
    value.replace(APOSTROPHE_PATTERN, "'").toLocaleLowerCase();
  return normalize(left) === normalize(right);
}
