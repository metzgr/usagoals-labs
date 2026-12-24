import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileJson,
  FileText,
  Layers3,
  Search,
  Server,
  ShieldCheck,
  Waypoints,
} from "lucide-react";

import { getOpenApiSchema } from "@/api/client";
import {
  isRequestCancelled,
  LatestRequestController,
  userSafeRequestMessage,
} from "@/api/request-resilience";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";
import { parseSearchScalar, useUrlSearchState } from "@/lib/url-search-state";
import { cn } from "@/lib/utils";

type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: {
    type?: string;
    default?: unknown;
  };
}

interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  description?: string;
  parameters?: OpenApiParameter[];
}

interface OpenApiSchema {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  paths: Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>;
  tags?: Array<{
    name: string;
    description?: string;
  }>;
}

interface EndpointRecord {
  id: string;
  method: HttpMethod;
  path: string;
  tag: string;
  summary: string;
  description?: string;
  parameters: OpenApiParameter[];
}

interface EndpointGroup {
  tag: string;
  title: string;
  description?: string;
  endpoints: EndpointRecord[];
}

const METHOD_STYLES: Record<HttpMethod, string> = {
  get: "bg-emerald-50 text-emerald-700 border-emerald-200",
  post: "bg-blue-50 text-blue-700 border-blue-200",
  put: "bg-amber-50 text-amber-700 border-amber-200",
  patch: "bg-violet-50 text-violet-700 border-violet-200",
  delete: "bg-rose-50 text-rose-700 border-rose-200",
};

const METHOD_ORDER: HttpMethod[] = ["get", "post", "put", "patch", "delete"];
const PRODUCTION_APP_URL = "https://apex.app.cloud.gov";
const PRODUCTION_API_BASE_URL = `${PRODUCTION_APP_URL}/api`;

function titleizeTag(tag: string) {
  return tag.replace(/[_-]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeTag(path: string, tag?: string) {
  if (path === "/api/health") return "platform";
  return tag ?? "other";
}

function paramType(parameter: OpenApiParameter) {
  return parameter.schema?.type ?? "string";
}

function buildCurl(endpoint: EndpointRecord) {
  const pathParameters = endpoint.parameters.filter((parameter) => parameter.in === "path");
  const queryParameters = endpoint.parameters.filter((parameter) => parameter.in === "query");

  let resolvedPath = endpoint.path;
  for (const parameter of pathParameters) {
    resolvedPath = resolvedPath.replace(`{${parameter.name}}`, `{${parameter.name}}`);
  }

  const queryString = queryParameters.length
    ? "?" +
      queryParameters
        .map((parameter) =>
          `${parameter.name}=${parameter.required ? `{${parameter.name}}` : `[${parameter.name}]`}`
        )
        .join("&")
    : "";

  return `curl -X ${endpoint.method.toUpperCase()} "${PRODUCTION_APP_URL}${resolvedPath}${queryString}"`;
}

function buildQueryExample(endpoint: EndpointRecord) {
  const queryParameters = endpoint.parameters.filter((parameter) => parameter.in === "query");
  if (queryParameters.length === 0) return null;

  return queryParameters
    .slice(0, 3)
    .map((parameter) => `${parameter.name}=${parameter.required ? "value" : "..."}`)
    .join("&");
}

function endpointUsageNotes(endpoint: EndpointRecord) {
  if (endpoint.path === "/api/documents") {
    return [
      "Use this as the starting point for corpus discovery and initial crawls.",
      "Paginate with limit and offset instead of assuming one response contains the full corpus.",
      "Use document IDs from this endpoint when calling extraction or PDF endpoints.",
    ];
  }

  if (endpoint.path === "/api/semantic/nodes") {
    return [
      "Use this as the canonical indexing feed for embeddings or hybrid retrieval.",
      "After an initial full crawl, switch to manifest and change-feed endpoints for sync.",
      "Preserve semantic_text, content_hash, updated_at, and provenance fields downstream.",
    ];
  }

  if (endpoint.path === "/api/semantic/changes") {
    return [
      "Use this after your first full semantic crawl, not before it.",
      "Apply upserts to refresh changed nodes and tombstones to delete removed nodes.",
      "Snapshot metadata in the same response helps consumers keep sync runs repeatable.",
    ];
  }

  if (endpoint.path === "/api/semantic/edges") {
    return [
      "Use this for deterministic graph structure such as hierarchy, topic, and mention edges.",
      "Most downstream graph systems should combine these explicit edges with semantic similarity.",
      "Filter by edge_type when you only need one relationship family.",
    ];
  }

  if (endpoint.path.startsWith("/api/extraction/")) {
    return [
      "Use this when you need one source document's extracted hierarchy.",
      "This is the best fit for document-specific applications, review tools, and mirrors.",
      "For semantic indexing across the full corpus, prefer the semantic node feed instead.",
    ];
  }

  if (endpoint.path === "/api/goals" || endpoint.path === "/api/objectives") {
    return [
      "Rows include both fresh LLM extractions and human-verified plan spines.",
      "Objectives carry parent goal, agency, and document context for catalog-style lists.",
      "Paginate with limit and offset; limit caps at 1000.",
    ];
  }

  if (endpoint.path === "/api/measures") {
    return [
      "Each measure embeds its plan context: agency, document, goal, objective, and element.",
      "Use measurement_instances for per-year targets and actuals when charting trends.",
      "Paginate with limit and offset; limit caps at 1000.",
    ];
  }

  if (endpoint.path === "/api/search") {
    return [
      "This is a keyword search endpoint over structured corpus records.",
      "For semantic retrieval, build on the semantic node feed in your own retrieval stack.",
      "Use node_type filters to narrow results by goals, objectives, or measures.",
    ];
  }

  return [
    "Preserve source provenance fields when present.",
    "Paginate list endpoints using limit and offset.",
    "Treat IDs as stable opaque identifiers.",
  ];
}

export default function ApiReferencePage() {
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const [schema, setSchema] = useState<OpenApiSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const query = parseSearchScalar(searchParams, "q");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showTopFade, setShowTopFade] = useState(false);
  const schemaRequestController = useRef<LatestRequestController | null>(null);
  if (schemaRequestController.current === null) {
    schemaRequestController.current = new LatestRequestController();
  }

  useEffect(() => {
    const request = schemaRequestController.current!.start();
    setLoading(true);
    setError(null);

    getOpenApiSchema<OpenApiSchema>(request.signal)
      .then((data) => {
        if (request.isCurrent()) setSchema(data);
      })
      .catch((requestError: unknown) => {
        if (
          !request.isCurrent() ||
          isRequestCancelled(requestError, request.signal)
        ) {
          return;
        }
        setError(
          userSafeRequestMessage(
            requestError,
            "The API reference could not be loaded. Please try again."
          )
        );
      })
      .finally(() => {
        if (!request.isCurrent()) return;
        setLoading(false);
        request.finish();
      });
    return () => request.cancel();
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const nextShowTopFade = window.scrollY > 4;
      setShowTopFade((current) => (
        current === nextShowTopFade ? current : nextShowTopFade
      ));
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const endpoints = useMemo(() => {
    if (!schema) return [];

    const records: EndpointRecord[] = [];

    for (const [path, methods] of Object.entries(schema.paths)) {
      for (const method of METHOD_ORDER) {
        const operation = methods[method];
        if (!operation) continue;

        records.push({
          id: `${method}:${path}`,
          method,
          path,
          tag: normalizeTag(path, operation.tags?.[0]),
          summary: operation.summary ?? `${method.toUpperCase()} ${path}`,
          description: operation.description,
          parameters: operation.parameters ?? [],
        });
      }
    }

    return records;
  }, [schema]);

  const filteredEndpoints = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return endpoints;

    return endpoints.filter((endpoint) => {
      const haystack = [
        endpoint.method,
        endpoint.path,
        endpoint.tag,
        endpoint.summary,
        endpoint.description,
        ...endpoint.parameters.map((parameter) => parameter.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [endpoints, query]);

  const groups = useMemo(() => {
    const tagDescriptions = new Map(
      (schema?.tags ?? []).map((tag) => [tag.name, tag.description ?? ""])
    );
    tagDescriptions.set("platform", "Health, availability, and machine-readable schema access.");

    const grouped = filteredEndpoints.reduce<Record<string, EndpointRecord[]>>((accumulator, endpoint) => {
      accumulator[endpoint.tag] = accumulator[endpoint.tag] ?? [];
      accumulator[endpoint.tag].push(endpoint);
      return accumulator;
    }, {});

    const preferredOrder = ["platform", "documents", "query", "semantic", "agencies", "search", "extraction"];

    return Object.entries(grouped)
      .map(([tag, tagEndpoints]) => ({
        tag,
        title: titleizeTag(tag),
        description: tagDescriptions.get(tag),
        endpoints: tagEndpoints,
      }))
      .sort((a, b) => {
        const aIndex = preferredOrder.indexOf(a.tag);
        const bIndex = preferredOrder.indexOf(b.tag);
        const normalizedA = aIndex === -1 ? preferredOrder.length : aIndex;
        const normalizedB = bIndex === -1 ? preferredOrder.length : bIndex;
        if (normalizedA !== normalizedB) return normalizedA - normalizedB;
        return a.title.localeCompare(b.title);
      });
  }, [filteredEndpoints, schema]);

  const sidebarSections = useMemo(() => {
    return [
      { id: "overview", label: "Overview" },
      { id: "getting-started", label: "Getting Started" },
      { id: "conventions", label: "Conventions" },
      ...groups.map((group) => ({
        id: `group-${group.tag}`,
        label: group.title,
      })),
    ];
  }, [groups]);

  function toggleExpanded(id: string) {
    setExpandedIds((current) => ({ ...current, [id]: !current[id] }));
  }

  async function copyCurl(endpoint: EndpointRecord) {
    try {
      await navigator.clipboard.writeText(buildCurl(endpoint));
      setCopiedId(endpoint.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === endpoint.id ? null : current));
      }, 1500);
    } catch {
      setCopiedId(null);
    }
  }

  if (loading) {
    return (
      <PageLoadingSpinner className="min-h-dvh" />
    );
  }

  if (error || !schema) {
    return (
      <div className="mx-auto min-h-dvh max-w-5xl p-6">
        <Card>
          <CardHeader>
            <CardTitle className="font-cond">API Reference Unavailable</CardTitle>
            <CardDescription>{error ?? "Could not load the API schema."}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div
      aria-busy={loading ? "true" : "false"}
      className="min-h-dvh bg-background"
    >
      <div className="mx-auto grid w-full max-w-7xl gap-8 p-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="pr-1 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-auto">
          <Card className="overflow-hidden bg-transparent">
            <CardHeader className="pb-4">
              <CardTitle className="font-cond text-lg">Table of Contents</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">

              <nav aria-label="API reference sections" className="space-y-1">
                {sidebarSections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="block rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {section.label}
                  </a>
                ))}
              </nav>

              <div className="space-y-2 border-t pt-4">
                <Button asChild className="w-full justify-between" variant="outline">
                  <a href="/api/openapi.json" target="_blank" rel="noreferrer">
                    OpenAPI JSON
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>

        <main
          id="api-reference-content"
          aria-label="API reference content"
          className="min-w-0"
        >
          <div
            data-api-top-fade
            className={cn(
              "pointer-events-none sticky top-0 z-20 -mb-12 h-12 bg-gradient-to-b from-background via-background/90 to-transparent transition-opacity duration-200",
              showTopFade ? "opacity-100" : "opacity-0"
            )}
          />
          <div className="space-y-8 pb-8">
          <section id="overview" className="scroll-mt-24 space-y-6">
            <div className="rounded-3xl border bg-gradient-to-br from-background via-background to-muted/40 p-8">
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5" />
                  Docs
                </div>
                <div className="space-y-3">
                  <h1 className="font-manuka text-[68px] font-bold leading-[1.05] tracking-[0.005em]">U.S. Strategy Data API</h1>
                  <p className="max-w-3xl text-base leading-7 text-muted-foreground">
                    The U.S. Strategy Data API provides read-only access to federal strategic plans, goals, objectives, key performance indicators, and more for downstream search, retrieval, and network-analysis applications examining the status of U.S. strategy execution.
                 </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border bg-background p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Server className="h-4 w-4" />
                      <span className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em]">Base URL</span>
                    </div>
                    <div className="mt-3 break-all font-mono text-sm text-foreground">
                      {PRODUCTION_API_BASE_URL}
                    </div>
                  </div>
                  <div className="rounded-2xl border bg-background p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Layers3 className="h-4 w-4" />
                      <span className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em]">Endpoint Groups</span>
                    </div>
                    <div className="mt-3 text-2xl font-semibold">{groups.length}</div>
                  </div>
                  <div className="rounded-2xl border bg-background p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Waypoints className="h-4 w-4" />
                      <span className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em]">Public Endpoints</span>
                    </div>
                    <div className="mt-3 text-2xl font-semibold">{endpoints.length}</div>
                  </div>
                  <div className="rounded-2xl border bg-background p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FileJson className="h-4 w-4" />
                      <span className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em]">Schema Version</span>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <Badge variant="secondary">{schema.info.version}</Badge>
                      <Badge variant="outline">OpenAPI {schema.openapi}</Badge>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="getting-started" className="scroll-mt-24 space-y-4">
            <div className="space-y-1">
              <h2 className="font-cond text-2xl font-semibold tracking-tight">Getting Started</h2>
              <p className="text-sm text-muted-foreground">
                Start from the public corpus contract, then layer your own retrieval or graph logic on top of it.
              </p>
            </div>

            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="font-cond text-lg">Quick Start cURL</CardTitle>
                  <CardDescription>Fetch the first page of source documents.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="relative rounded-lg border bg-taupe-950 px-3 py-2.5 pr-12 text-taupe-100">
                    <div className="api-code-scrollbar overflow-x-auto">
                      <pre className="text-xs leading-5">
{`curl "${PRODUCTION_API_BASE_URL}/documents?limit=50&offset=0"`}
                      </pre>
                    </div>
                    <div className="absolute inset-y-0 right-3 flex items-center">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={copiedId === "quick-start-curl" ? "cURL copied" : "Copy cURL command"}
                        title={copiedId === "quick-start-curl" ? "Copied" : "Copy cURL"}
                        className="h-7 w-7 rounded-md bg-white/10 text-taupe-100 hover:bg-white/20 hover:text-white"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              `curl "${PRODUCTION_API_BASE_URL}/documents?limit=50&offset=0"`
                            );
                            setCopiedId("quick-start-curl");
                            window.setTimeout(() => {
                              setCopiedId((current) =>
                                current === "quick-start-curl" ? null : current
                              );
                            }, 1500);
                          } catch {
                            setCopiedId(null);
                          }
                        }}
                      >
                        {copiedId === "quick-start-curl" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="font-cond text-lg">Recommended Integration Flow</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-muted-foreground">
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">1. Discover documents</div>
                    <p className="mt-1">Start with `GET /api/documents` and filter to strategic plans or reports in your own consumer app.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">2. Pull extracted structure</div>
                    <p className="mt-1">Use `GET /api/extraction/{'{document_id}'}` for a full goal-objective-measure hierarchy per document.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">3. Index semantic nodes</div>
                    <p className="mt-1">Use `GET /api/semantic/manifest` for sync state, then `GET /api/semantic/nodes` as the canonical feed for embeddings, vector indexes, and retrieval pipelines across downstream apps. The feed includes goals, objectives, topics, and higher-level summary nodes.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">4. Sync incrementally</div>
                    <p className="mt-1">After the first full crawl, use `GET /api/semantic/changes` plus snapshot IDs and tombstones to keep downstream indexes up to date.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">5. Preserve provenance</div>
                    <p className="mt-1">Keep fields like `source_page`, `source_text`, `source_heading`, and `summary_citations` available downstream.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">6. Traverse graph edges</div>
                    <p className="mt-1">Use `GET /api/semantic/edges` and `GET /api/semantic/nodes/{'{node_id}'}/neighbors` for typed hierarchy, topic, agency, stakeholder, and shared-priority relationships. Downstream clustering should usually combine these explicit edges with its own semantic-similarity layer.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">7. Keep topics as an overlay</div>
                    <p className="mt-1">Normalized topics are a lightweight curation layer on top of extracted goal tags. They improve retrieval and clustering without rewriting verified extraction records.</p>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <div className="font-medium text-foreground">8. Respect review metadata</div>
                    <p className="mt-1">Use `qa_status`, confidence fields, and document status to distinguish higher-confidence records.</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          <section id="conventions" className="scroll-mt-24 space-y-4">
            <div className="space-y-1">
              <h2 className="font-cond text-2xl font-semibold tracking-tight">Conventions</h2>
              <p className="text-sm text-muted-foreground">
                A few rules matter if you want a stable integration instead of a brittle one.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 font-cond text-lg">
                    <ShieldCheck className="h-4 w-4" />
                    Data Contract
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>Treat IDs as stable opaque identifiers.</p>
                  <p>Expect nullable fields where source documents omit metadata.</p>
                  <p>Product endpoints favor LLM-derived product data over benchmark-only review data.</p>
                  <p>APEX exposes a stable corpus contract, not a prescribed embedding or vector-search stack.</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 font-cond text-lg">
                    <FileText className="h-4 w-4" />
                    Pagination
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>List endpoints use `limit` and `offset`.</p>
                  <p>Continue paging until the returned page is empty or `offset &gt;= total`.</p>
                  <p>Cache read responses where possible; most corpus data changes slowly.</p>
                  <p>For semantic sync, prefer manifest plus change-feed endpoints over full recrawls after initial indexing.</p>
                </CardContent>
              </Card>
            </div>
          </section>

          <section className="space-y-8">
            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="font-cond text-2xl font-semibold tracking-tight">Endpoints</h2>
              </div>
              <div className="relative max-w-xl">
                <SearchInput
                  value={query}
                  onValueChange={(value) => {
                    updateSearchParams({ q: value }, { replace: true });
                  }}
                  placeholder="Search endpoints by path, method, tag, or parameter"
                  inputClassName="focus-visible:ring-offset-0"
                  ariaLabel="Search API endpoints"
                />
              </div>
              <p id="endpoint-search-help" className="sr-only">
                Filter the endpoint list by method, path, tag, summary, description, or parameter name.
              </p>
            </div>

            {groups.length === 0 ? (
              <Card>
                <CardContent aria-live="polite" className="p-10 text-center text-sm text-muted-foreground">
                  No endpoints match your search.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-8">
                {groups.map((group) => (
                  <section
                    key={group.tag}
                    id={`group-${group.tag}`}
                    className="scroll-mt-24 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="font-cond text-xl font-semibold">{group.title}</h3>
                        {group.description ? (
                          <p className="text-sm text-muted-foreground">{group.description}</p>
                        ) : null}
                      </div>
                      <Badge variant="outline">{group.endpoints.length} endpoints</Badge>
                    </div>

                    <div className="space-y-3">
                      {group.endpoints.map((endpoint) => {
                        const isExpanded = expandedIds[endpoint.id] ?? false;
                        const curl = buildCurl(endpoint);
                        const resolvedCurl = curl.replace(
                          "http://127.0.0.1:8000/api",
                          PRODUCTION_API_BASE_URL
                        );
                        const queryExample = buildQueryExample(endpoint);

                        return (
                          <Card key={endpoint.id} className="overflow-hidden">
                            <CardContent className="p-0">
                              <button
                                type="button"
                                onClick={() => toggleExpanded(endpoint.id)}
                                aria-expanded={isExpanded}
                                aria-controls={`endpoint-panel-${endpoint.id}`}
                                className="flex w-full items-start justify-between gap-4 p-5 text-left transition-colors hover:bg-muted/30"
                              >
                                <div className="min-w-0 space-y-3">
                                  <div className="flex flex-wrap items-center gap-3">
                                    <Badge
                                      variant="outline"
                                      className={cn("border hover:bg-inherit hover:text-inherit", METHOD_STYLES[endpoint.method])}
                                    >
                                      {endpoint.method.toUpperCase()}
                                    </Badge>
                                    <code className="rounded bg-muted px-2 py-1 text-xs text-foreground">
                                      {endpoint.path}
                                    </code>
                                    {queryExample ? (
                                      <span className="text-xs text-muted-foreground">?{queryExample}</span>
                                    ) : null}
                                  </div>
                                  <div className="space-y-1">
                                    <div className="text-base font-medium">{endpoint.summary}</div>
                                    {endpoint.description ? (
                                      <p className="max-w-3xl text-sm text-muted-foreground">
                                        {endpoint.description}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                                {isExpanded ? (
                                  <ChevronDown className="mt-1 h-4 w-4 flex-shrink-0 text-muted-foreground" />
                                ) : (
                                  <ChevronRight className="mt-1 h-4 w-4 flex-shrink-0 text-muted-foreground" />
                                )}
                              </button>

                              {isExpanded ? (
                                <div id={`endpoint-panel-${endpoint.id}`} className="border-t bg-muted/20 p-5">
                                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                                    <div className="space-y-5">
                                      <div className="space-y-2">
                                        <div className="text-sm font-medium">Request</div>
                                        {endpoint.parameters.length === 0 ? (
                                          <p className="text-sm text-muted-foreground">
                                            No path or query parameters.
                                          </p>
                                        ) : (
                                          <div className="space-y-2">
                                            {endpoint.parameters.map((parameter) => (
                                              <div
                                                key={`${endpoint.id}:${parameter.in}:${parameter.name}`}
                                                className="rounded-lg border bg-background p-3"
                                              >
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <code className="text-sm font-medium">
                                                    {parameter.name}
                                                  </code>
                                                  <Badge variant="outline">{parameter.in}</Badge>
                                                  <Badge variant="secondary">
                                                    {paramType(parameter)}
                                                  </Badge>
                                                  {parameter.required ? (
                                                    <Badge className="bg-foreground text-background">
                                                      Required
                                                    </Badge>
                                                  ) : null}
                                                </div>
                                                {parameter.description ? (
                                                  <p className="mt-2 text-sm text-muted-foreground">
                                                    {parameter.description}
                                                  </p>
                                                ) : null}
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>

                                      <div className="space-y-2">
                                        <div className="text-sm font-medium">Example cURL</div>
                                        <div className="relative rounded-md border bg-taupe-950 px-3 py-2.5 pr-12 text-taupe-100">
                                          <div className="api-code-scrollbar overflow-x-auto">
                                            <pre className="text-xs leading-5">{resolvedCurl}</pre>
                                          </div>
                                          <div className="absolute inset-y-0 right-3 flex items-center">
                                            <Button
                                              type="button"
                                              size="icon"
                                              variant="ghost"
                                              aria-label={copiedId === endpoint.id ? "cURL copied" : "Copy cURL command"}
                                              title={copiedId === endpoint.id ? "Copied" : "Copy cURL"}
                                              className="h-7 w-7 rounded-md bg-white/10 text-taupe-100 hover:bg-white/20 hover:text-white"
                                              onClick={async () => {
                                                try {
                                                  await navigator.clipboard.writeText(resolvedCurl);
                                                  setCopiedId(endpoint.id);
                                                  window.setTimeout(() => {
                                                    setCopiedId((current) =>
                                                      current === endpoint.id ? null : current
                                                    );
                                                  }, 1500);
                                                } catch {
                                                  setCopiedId(null);
                                                }
                                              }}
                                            >
                                              {copiedId === endpoint.id ? (
                                                <Check className="h-3.5 w-3.5" />
                                              ) : (
                                                <Copy className="h-3.5 w-3.5" />
                                              )}
                                            </Button>
                                          </div>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="space-y-5">
                                      <div className="rounded-xl border bg-background p-4">
                                        <div className="text-sm font-medium">Response Contract</div>
                                        <p className="mt-2 text-sm text-muted-foreground">
                                          Use the live schema for exact field definitions and nested models.
                                        </p>
                                        <Button asChild size="sm" variant="outline" className="mt-4">
                                          <a href="/api/openapi.json" target="_blank" rel="noreferrer">
                                            Open schema
                                            <ExternalLink className="ml-2 h-3.5 w-3.5" />
                                          </a>
                                        </Button>
                                      </div>

                                      <div className="rounded-xl border bg-background p-4">
                                        <div className="text-sm font-medium">Integration Notes</div>
                                        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                                          {endpointUsageNotes(endpoint).map((note) => (
                                            <li key={`${endpoint.id}:${note}`}>{note}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ) : null}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
          </div>
        </main>
      </div>
    </div>
  );
}
