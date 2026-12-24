import { AlertTriangle, CheckCircle2 } from "lucide-react";

import type { Document } from "@/api/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ReviewQaPanel({ document }: { document: Document }) {
  if (!document.qa_status) return null;

  const passed = document.qa_status === "pass";
  const findingCount = document.qa_findings?.length || 0;
  const tone = passed ? "border-emerald-200 bg-emerald-50/70" : "border-amber-200 bg-amber-50/80";
  const iconTone = passed ? "text-emerald-700" : "text-amber-700";
  const textTone = passed ? "text-emerald-900" : "text-amber-900";
  const descriptionTone = passed ? "text-emerald-900/80" : "text-amber-900/80";
  const StatusIcon = passed ? CheckCircle2 : AlertTriangle;
  const description = passed
    ? "No issues found after checking for common problems related to structure, numbering, jargon, truncation, and sourcing."
    : `${document.qa_confidence ? `Confidence: ${document.qa_confidence}. ` : ""}${
        findingCount > 0
          ? `${findingCount} finding${findingCount === 1 ? "" : "s"} recorded.`
          : "No structural findings recorded."
      }`;

  return (
    <Card className={tone}>
      <CardHeader>
        <div className="flex items-center gap-2">
          <StatusIcon className={`h-4 w-4 ${iconTone}`} />
          <CardTitle className={`text-base ${textTone}`}>
            {passed ? "Extraction Passed QA" : document.qa_status === "warn" ? "Extraction Issues Found" : "Extraction Failed QA"}
          </CardTitle>
        </div>
        <CardDescription className={descriptionTone}>{description}</CardDescription>
      </CardHeader>
      {document.qa_findings && document.qa_findings.length > 0 ? (
        <CardContent className="pt-0">
          <div className="space-y-3">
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
        </CardContent>
      ) : null}
    </Card>
  );
}
