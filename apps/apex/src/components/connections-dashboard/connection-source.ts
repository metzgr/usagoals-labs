import type {
  PlanConnectionListItem,
  PlanConnectionSourceType,
  PlanConnectionsResponse,
} from "@/api/client";

export const CBJ_CONNECTION_SOURCE_TYPE =
  "congressional_budget_justification" satisfies PlanConnectionSourceType;

export const CONNECTION_SOURCE_TYPES = [
  "strategic_plan",
  "ai_use_case_inventory",
  CBJ_CONNECTION_SOURCE_TYPE,
] as const satisfies readonly PlanConnectionSourceType[];

export function connectionSourceType(
  connection: PlanConnectionListItem
): PlanConnectionSourceType {
  const explicit = connection.source_type ?? connection.source?.type;
  if (explicit === "ai_use_case_inventory") return "ai_use_case_inventory";
  if (explicit === CBJ_CONNECTION_SOURCE_TYPE) {
    return CBJ_CONNECTION_SOURCE_TYPE;
  }
  return "strategic_plan";
}

export const CONNECTION_SOURCE_TYPE_LABELS: Record<
  PlanConnectionSourceType,
  string
> = {
  strategic_plan: "Strategic Plans",
  ai_use_case_inventory: "AI Use Case Inventories",
  [CBJ_CONNECTION_SOURCE_TYPE]: "Congressional Budget Justifications",
};

export function connectionSourceTypeLabel(
  sourceType: PlanConnectionSourceType
): string {
  return CONNECTION_SOURCE_TYPE_LABELS[sourceType];
}

/** Prefer the API's published source registry, with a list-derived fallback. */
export function connectionSourceTypesForResponse(
  response: PlanConnectionsResponse | null | undefined,
  selected?: PlanConnectionSourceType | null
): PlanConnectionSourceType[] {
  const advertised = new Set<PlanConnectionSourceType>(
    response?.source_types?.length
      ? response.source_types
      : (response?.connections ?? []).map(connectionSourceType)
  );
  if (selected) advertised.add(selected);
  return CONNECTION_SOURCE_TYPES.filter((sourceType) =>
    advertised.has(sourceType)
  );
}

export function connectionSourceLabel(connection: PlanConnectionListItem): string {
  return (
    connection.source?.label?.trim() ||
    connection.source?.title?.trim() ||
    connection.source_plan?.title?.trim() ||
    "Connection source"
  );
}

export function connectionSourceOrganization(
  connection: PlanConnectionListItem
): string {
  return (
    connection.source?.organization_name?.trim() ||
    connection.source_plan?.agency_name?.trim() ||
    ""
  );
}

export function connectionSourceAbbreviation(
  connection: PlanConnectionListItem
): string {
  return (
    connection.source?.abbreviation?.trim() ||
    connection.source_plan?.agency_abbreviation?.trim() ||
    ""
  );
}

export function connectionSourceIdentity(connection: PlanConnectionListItem): string {
  const sourceType = connectionSourceType(connection);
  if (sourceType === "ai_use_case_inventory") {
    return [
      sourceType,
      connectionSourceOrganization(connection).toLowerCase(),
      connectionSourceLabel(connection).toLowerCase(),
    ].join(":");
  }
  const sourceKey =
    connection.source?.key?.trim() ||
    (connection.source_plan?.id != null
      ? String(connection.source_plan.id)
      : connectionSourceLabel(connection));
  return `${sourceType}:${sourceKey}`;
}

export function connectionIdentity(connection: PlanConnectionListItem): string {
  return (
    connection.connection_key?.trim() ||
    (connection.id != null
      ? `${connectionSourceType(connection)}:${connection.id}`
      : [
          connectionSourceIdentity(connection),
          connection.target.key ?? connection.target.id,
          connection.anchor_objective.id,
        ].join(":"))
  );
}

export function connectionRequestId(
  connection: PlanConnectionListItem
): string | number | null {
  return connection.connection_key?.trim() || (connection.id ?? null);
}

export function connectionTargetIdentity(connection: PlanConnectionListItem): string {
  return [
    connectionSourceIdentity(connection),
    connection.target.type,
    connection.target.key ?? connection.target.id,
  ].join(":");
}

export function isExternalConnectionHref(href: string | null | undefined): boolean {
  return /^https?:\/\//i.test(href?.trim() ?? "");
}
