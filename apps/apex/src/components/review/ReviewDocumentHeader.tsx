import type { ReactNode } from "react";
import { AlertTriangle, Building2, CheckCircle2 } from "lucide-react";

import type { Document } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function prettyType(documentType?: string) {
  if (documentType === "strategic_plan") return "Strategic Plan";
  if (documentType === "performance_report") return "Performance Report";
  return "Document";
}

export function ReviewDocumentHeader({
  document,
  showDocumentId = true,
  showQa = true,
  showTypeMeta = true,
  className,
  titleClassName,
  children,
}: {
  document: Document;
  showDocumentId?: boolean;
  showQa?: boolean;
  showTypeMeta?: boolean;
  className?: string;
  titleClassName?: string;
  children?: ReactNode;
}) {
  const displayTitle = document.standardized_title || document.title;
  const hasQa = showQa && Boolean(document.qa_status);
  const passed = document.qa_status === "pass";
  const findingCount = document.qa_findings?.length || 0;
  const qaTone = passed ? "border-emerald-200 bg-emerald-50/70" : "border-amber-200 bg-amber-50/80";
  const qaIconTone = passed ? "text-emerald-700" : "text-amber-700";
  const qaTextTone = passed ? "text-emerald-900" : "text-amber-900";
  const qaDescriptionTone = passed ? "text-emerald-900/80" : "text-amber-900/80";
  const StatusIcon = passed ? CheckCircle2 : AlertTriangle;
  const qaDescription = passed
    ? "No issues found after checking for common problems related to structure, numbering, jargon, truncation, and sourcing."
    : `${document.qa_confidence ? `Confidence: ${document.qa_confidence}. ` : ""}${
        findingCount > 0
          ? `${findingCount} finding${findingCount === 1 ? "" : "s"} recorded.`
          : "No structural findings recorded."
      }`;

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <CardTitle className={titleClassName ?? "text-2xl"}>{displayTitle}</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-taupe-600">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-4 w-4" />
                {document.agency_name || "Agency not inferred"}
              </span>
              {showTypeMeta ? (
                <>
                  <span>{prettyType(document.document_type)}</span>
                  <span>{document.fiscal_year || "Fiscal period not inferred"}</span>
                </>
              ) : null}
            </CardDescription>
          </div>
          {showDocumentId ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Document #{document.id}</Badge>
            </div>
          ) : null}
        </div>
      </CardHeader>
      {children ? <CardContent className="pt-0">{children}</CardContent> : null}
      {hasQa ? (
        <CardContent className="pt-0">
          <div className={`rounded-lg border p-5 ${qaTone}`}>
            <div className="flex items-center gap-2">
              <StatusIcon className={`h-4 w-4 ${qaIconTone}`} />
              <div className={`text-base font-semibold ${qaTextTone}`}>
                {passed
                  ? "Passed Extraction QA"
                  : document.qa_status === "warn"
                    ? "Extraction Issues Found"
                    : "Extraction Failed QA"}
              </div>
            </div>
            <div className={`mt-1 text-sm ${qaDescriptionTone}`}>{qaDescription}</div>
            {document.qa_findings && document.qa_findings.length > 0 ? (
              <div className="mt-4 space-y-3">
                {document.qa_findings.map((finding, index) => (
                  <div
                    key={`${finding.target_number || index}-${finding.issue}`}
                    className="rounded-lg border border-black/5 bg-white/60 p-3"
                  >
                    <div className="text-sm font-medium text-taupe-900">
                      {finding.target_number ? `${finding.target_number}: ` : ""}
                      {finding.issue}
                    </div>
                    {finding.evidence ? (
                      <div className="mt-1 text-sm text-taupe-600">{finding.evidence}</div>
                    ) : null}
                    {finding.recommendation ? (
                      <div className="mt-1 text-sm text-taupe-700">Fix: {finding.recommendation}</div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}
