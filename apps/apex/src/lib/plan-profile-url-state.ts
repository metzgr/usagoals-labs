export type PlanProfileDetail =
  | { type: "connection"; key: string }
  | { type: "measure"; id: number }
  | { type: "win"; id: number };

function parsePositiveSafeInteger(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Parse the stable, shareable identity for a PlanProfile detail sheet. */
export function parsePlanProfileDetail(
  value: string | null
): PlanProfileDetail | null {
  if (!value) return null;
  if (value.startsWith("connection:")) {
    const key = value.slice("connection:".length);
    return key ? { type: "connection", key } : null;
  }

  for (const type of ["measure", "win"] as const) {
    const prefix = `${type}:`;
    if (!value.startsWith(prefix)) continue;
    const id = parsePositiveSafeInteger(value.slice(prefix.length));
    return id === null ? null : { type, id };
  }
  return null;
}

export function planProfileDetailParam(detail: PlanProfileDetail): string {
  return detail.type === "connection"
    ? `connection:${detail.key}`
    : `${detail.type}:${detail.id}`;
}
