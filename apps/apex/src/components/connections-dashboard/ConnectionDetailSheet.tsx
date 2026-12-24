import {
  type AnchorHTMLAttributes,
  forwardRef,
  useEffect,
  useRef,
  useState,
} from "react";
import { ArrowRight, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";

import {
  getConnection,
  type PlanConnectionDetail,
  type PlanConnectionEvidence,
  type PlanConnectionListItem,
} from "@/api/client";
import {
  isRequestCancelled,
  LatestRequestController,
} from "@/api/request-resilience";
import { CitationDialog } from "@/components/CitationDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  connectionRequestId,
  connectionSourceLabel,
  isExternalConnectionHref,
} from "./connection-source";

function displayLabel(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const ConnectionDestinationLink = forwardRef<
  HTMLAnchorElement,
  AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }
>(function ConnectionDestinationLink({ href, children, ...props }, ref) {
  const external = isExternalConnectionHref(href);
  if (!external && href.startsWith("/extraction/")) {
    return (
      <Link
        {...props}
        ref={ref}
        to={href}
        data-connection-profile-link="client"
      >
        {children}
      </Link>
    );
  }
  return (
    <a
      {...props}
      ref={ref}
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {children}
    </a>
  );
});

function connectionTargetTypeLabel(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "goal") return "Goal";
  if (normalized === "objective") return "Objective";
  if (normalized === "strategic_plan_element") return "Subgoal";
  if (normalized === "performance_indicator") return "Measure";
  if (normalized === "ai_use_case") return "AI Use Case";
  if (
    normalized === "cbj_line_item" ||
    normalized === "budget_line_item" ||
    normalized === "appropriation_line_item"
  ) {
    return "Budget line item";
  }
  return displayLabel(value);
}

function ConnectionSourceBanner({
  sourceTitle,
  targetType,
  targetTitle,
}: {
  sourceTitle: string;
  targetType: string;
  targetTitle: string;
}) {
  const elementType = connectionTargetTypeLabel(targetType);
  const bannerText = `${sourceTitle} · ${elementType} · ${targetTitle}`;

  return (
    <SheetDescription
      className="!-mx-6 !mt-4 min-w-0 overflow-hidden whitespace-nowrap border-y border-taupe-400/70 px-6 py-2.5 font-cond text-xs font-semibold uppercase tracking-[0.02em] text-muted-foreground"
      aria-label={bannerText}
      title={bannerText}
      data-connection-source-banner
    >
      <span className="block truncate">
        <span>{sourceTitle}</span>
        <span
          aria-hidden="true"
          className="relative -top-px mx-2 inline-block size-1 rounded-full bg-foreground align-middle"
        />
        <span>{elementType}</span>
        <span
          aria-hidden="true"
          className="relative -top-px mx-2 inline-block size-1 rounded-full bg-foreground align-middle"
        />
        <span>{targetTitle}</span>
      </span>
    </SheetDescription>
  );
}

export function connectionAnalysisItems(rationale: string | null | undefined): string[] {
  if (!rationale) return [];
  return rationale
    .split(/\n+/)
    .map((item) => item.replace(/^[-•]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 3);
}

function ConnectionProfileField({
  label,
  items,
}: {
  label: string;
  items: string[];
}) {
  return (
    <Card
      className="rounded-none border-0 border-t border-border/70 bg-muted/60 shadow-none first:rounded-t-lg first:border-t-0 last:rounded-b-lg"
      data-preview-field-card
      data-preview-field-label={label}
    >
      <CardHeader className="flex flex-col gap-0 p-3 pb-0">
        <CardTitle
          className="font-cond text-sm font-semibold uppercase leading-5 tracking-[0.02em] text-muted-foreground"
          data-preview-field-heading
        >
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-[22px] pt-4 text-[15px] leading-[23px] text-foreground">
        <ul className="flex flex-col gap-2.5 px-4">
          {items.map((item, index) => (
            <li key={`${index}:${item}`} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="shrink-0 text-[10px] leading-[23px]"
                data-connection-profile-bullet
              >
                ▶
              </span>
              <span className="min-w-0 whitespace-pre-wrap break-words">
                {item}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function connectionEvidenceElementLabel(evidence: PlanConnectionEvidence): string {
  if (evidence.field_label?.trim()) return evidence.field_label.trim();
  const type = connectionTargetTypeLabel(evidence.entity_type);
  return [type, evidence.entity_number].filter(Boolean).join(" ");
}

function ConnectionEvidenceMetadata({
  evidence,
}: {
  evidence: PlanConnectionEvidence;
}) {
  const elementLabel = connectionEvidenceElementLabel(evidence);
  const isAiUseCase = evidence.entity_type.trim().toLowerCase() === "ai_use_case";
  const fullLabel = isAiUseCase
    ? `${evidence.entity_title}: ${elementLabel}`
    : `${elementLabel}: ${evidence.entity_title}`;

  return (
    <span
      className="mt-1.5 flex min-w-0 max-w-sm items-baseline text-[11px] font-medium leading-none text-muted-foreground"
      title={fullLabel}
      data-connection-evidence-metadata
    >
      {isAiUseCase ? (
        <>
          <span className="min-w-0 truncate">{evidence.entity_title}</span>
          <span className="shrink-0">:&nbsp;{elementLabel}</span>
        </>
      ) : (
        <>
          <span className="shrink-0">{elementLabel}:&nbsp;</span>
          <span className="min-w-0 truncate">{evidence.entity_title}</span>
        </>
      )}
    </span>
  );
}

function ConnectionEvidencePagePill({ evidence }: { evidence: PlanConnectionEvidence }) {
  const [open, setOpen] = useState(false);
  if (!evidence.source_page || !evidence.document_id) return null;

  return (
    <>
      <button
        type="button"
        className="shrink-0"
        aria-label={`Open source PDF on page ${evidence.source_page}`}
        onClick={() => setOpen(true)}
      >
        <Badge
          variant="secondary"
          className="shrink-0 whitespace-nowrap bg-muted font-sans text-xs leading-none transition-colors hover:bg-muted-foreground/20"
        >
          p. {evidence.source_page}
        </Badge>
      </button>
      <CitationDialog
        open={open}
        onOpenChange={setOpen}
        documentId={evidence.document_id}
        page={evidence.source_page}
        highlightText={evidence.quote}
        documentTitle={`${connectionEvidenceElementLabel(evidence)} source`}
      />
    </>
  );
}

function ConnectionEvidenceTable({
  evidence,
  sourceTitle,
}: {
  evidence: PlanConnectionEvidence[];
  sourceTitle: string;
}) {
  const sourceEvidence = evidence.filter(
    (item) => ["source", "target"].includes(item.side.trim().toLowerCase())
  );
  if (sourceEvidence.length === 0) return null;
  const hasPageReferences = sourceEvidence.some(
    (item) => item.source_page != null && item.document_id != null
  );

  return (
    <section aria-labelledby="connection-key-quotes" data-connection-evidence-table>
      <h3 id="connection-key-quotes" className="sr-only">
        Source key quotes
      </h3>
      <Table className="table-fixed border-t-2 border-foreground text-left text-[13px] leading-5">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-auto px-0 py-2 pr-3 font-cond text-[11px] font-semibold uppercase tracking-[0.02em] text-muted-foreground">
              <span className="block truncate" title={`From ${sourceTitle}`}>
                From {sourceTitle}
              </span>
            </TableHead>
            {hasPageReferences ? (
              <TableHead className="h-auto w-14 px-0 py-2 text-right font-cond text-[11px] font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                Page
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sourceEvidence.map((item) => {
            const href = item.profile_href?.trim() || item.source_url?.trim() || "";
            const quoteClassName =
              "rounded-sm font-serif text-sm font-medium italic leading-6 text-foreground/75 no-underline decoration-1 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:underline";
            return (
              <TableRow key={item.id} className="hover:bg-transparent">
                <TableCell className="w-full px-0 py-3 pr-3 align-top">
                  {href ? (
                    <ConnectionDestinationLink
                      href={href}
                      className={quoteClassName}
                    >
                      “{item.quote}”
                    </ConnectionDestinationLink>
                  ) : (
                    <span className={quoteClassName}>“{item.quote}”</span>
                  )}
                  <ConnectionEvidenceMetadata evidence={item} />
                </TableCell>
                {hasPageReferences ? (
                  <TableCell className="w-14 px-0 py-3 text-right align-top">
                    {item.source_page && item.document_id ? (
                      <ConnectionEvidencePagePill evidence={item} />
                    ) : (
                      <span aria-hidden="true" className="text-muted-foreground">
                        —
                      </span>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

export function ConnectionDetailContent({ detail }: { detail: PlanConnectionDetail }) {
  const analysis = (
    detail.analysis ?? connectionAnalysisItems(detail.rationale)
  ).slice(0, 3);
  const opportunities = (
    detail.opportunities ??
    detail.potential_actions ??
    []
  ).slice(0, 3);
  const sourceTitle = connectionSourceLabel(detail);
  const targetIsExternal = isExternalConnectionHref(detail.target.profile_href);

  return (
    <>
      <SheetHeader className="space-y-0 p-6 pb-0 text-left">
        <div>
          <Badge variant="outline">Connection</Badge>
        </div>
        <SheetTitle className="!mt-4 font-manuka text-5xl font-bold leading-[1.1] text-foreground">
          {detail.summary}
        </SheetTitle>
        <ConnectionSourceBanner
          sourceTitle={sourceTitle}
          targetType={detail.target.type}
          targetTitle={detail.target.title}
        />
      </SheetHeader>

      <div className="flex flex-col gap-6 px-6 pb-6 pt-5">
        <section
          aria-label="Connection details"
          data-preview-field-stack
          className="flex flex-col gap-0"
        >
          <ConnectionProfileField label="Analysis" items={analysis} />
          <ConnectionProfileField label="Opportunities" items={opportunities} />
        </section>
        <ConnectionEvidenceTable evidence={detail.evidence ?? []} sourceTitle={sourceTitle} />
      </div>

      <SheetFooter className="sticky bottom-0 mt-auto border-t border-taupe-400/70 bg-background p-4">
        <Button asChild type="button" className="w-full gap-2 text-base font-medium">
          <ConnectionDestinationLink
            href={detail.target.profile_href}
          >
            Go to connection
            {targetIsExternal ? (
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            )}
          </ConnectionDestinationLink>
        </Button>
      </SheetFooter>
    </>
  );
}

/** Fetches the auditable detail record only after a list row is opened. */
export function ConnectionDetailSheet({
  connection,
  onOpenChange,
}: {
  connection: PlanConnectionListItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [detail, setDetail] = useState<PlanConnectionDetail | null>(null);
  const [error, setError] = useState(false);
  const requestController = useRef<LatestRequestController | null>(null);
  if (requestController.current === null) {
    requestController.current = new LatestRequestController();
  }

  useEffect(() => {
    if (!connection) {
      requestController.current!.cancel();
      setDetail(null);
      setError(false);
      return;
    }

    const request = requestController.current!.start();
    setDetail(null);
    setError(false);
    const requestId = connectionRequestId(connection);
    if (requestId == null) {
      setError(true);
      request.finish();
      return () => request.cancel();
    }
    getConnection(requestId, request.signal)
      .then((nextDetail) => {
        if (request.isCurrent()) setDetail(nextDetail);
      })
      .catch((requestError: unknown) => {
        if (
          !request.isCurrent() ||
          isRequestCancelled(requestError, request.signal)
        ) {
          return;
        }
        setError(true);
      })
      .finally(() => request.finish());
    return () => request.cancel();
  }, [connection]);

  if (!connection) return <Sheet open={false} onOpenChange={onOpenChange} />;

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl"
      >
        {detail ? (
          <ConnectionDetailContent detail={detail} />
        ) : (
          <>
            <SheetHeader className="space-y-0 p-6 pb-0 text-left">
              <div>
                <Badge variant="outline">Connection</Badge>
              </div>
              <SheetTitle className="!mt-4 font-manuka text-5xl font-bold leading-[1.1] text-foreground">
                {connection.summary}
              </SheetTitle>
              <ConnectionSourceBanner
                sourceTitle={connectionSourceLabel(connection)}
                targetType={connection.target.type}
                targetTitle={connection.target.title}
              />
            </SheetHeader>
            <div className="flex flex-1 items-center justify-center p-10" aria-live="polite">
              {error ? (
                <p className="text-sm text-muted-foreground">
                  Connection details could not be loaded.
                </p>
              ) : (
                <InlineLoadingSpinner className="size-4" />
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
