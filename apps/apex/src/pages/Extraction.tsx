import { lazy, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import {
  getDocument,
  getEvaluationReview,
  getReportMeasureFacts,
  type Document,
  type EvaluationReview,
  type ReportMeasureFact,
} from "../api/client";
import { PdfViewer } from "../components/PdfViewer";
import { ReviewDocumentHeader } from "../components/review/ReviewDocumentHeader";
import { ReviewDocumentContext } from "../components/review/ReviewDocumentContext";
import { ReviewHierarchy, type ReviewSelection } from "../components/review/ReviewHierarchy";
import { ReviewRawPayload } from "../components/review/ReviewRawPayload";
import { ReviewToolbar } from "../components/review/ReviewToolbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";
import { hasAcceptedFullExtraction } from "@/lib/full-extraction";
import { useUrlSearchState } from "@/lib/url-search-state";

const PlanProfile = lazy(() => import("./PlanProfile"));

function compactValue(value: number, fallback: string) {
  return value > 0 ? String(value) : fallback;
}

function initialReviewSelection(document: Document | null, review: EvaluationReview | null): ReviewSelection | null {
  if (!document || !review) return null;

  const reviewDocument = review.document;

  if (reviewDocument.vision) {
    return {
      title: reviewDocument.vision,
      sourcePage: reviewDocument.vision_page,
      highlightText: reviewDocument.vision,
    };
  }

  if (reviewDocument.mission) {
    return {
      title: reviewDocument.mission,
      sourcePage: reviewDocument.mission_page,
      highlightText: reviewDocument.mission,
    };
  }

  if (reviewDocument.values && reviewDocument.values.length > 0) {
    return {
      title: reviewDocument.values.join(" • "),
      sourcePage: reviewDocument.values_pages?.[0],
      highlightText: reviewDocument.values[0] || "Values",
    };
  }

  const firstGoal = review.llm_goals[0];
  if (!firstGoal) return null;

  return {
    title: firstGoal.source_text || firstGoal.title,
    sourcePage: firstGoal.source_page,
    description: firstGoal.subtitle || firstGoal.description,
    highlightText: firstGoal.source_highlight_text || firstGoal.source_text || firstGoal.title,
  };
}

export default function Extraction() {
  const { documentId } = useParams<{ documentId: string }>();
  const navigate = useNavigate();
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const [document, setDocument] = useState<Document | null>(null);
  const [review, setReview] = useState<EvaluationReview | null>(null);
  const [reportMeasures, setReportMeasures] = useState<ReportMeasureFact[]>([]);
  const showRaw = searchParams.get("raw") === "1";
  const [selectedSource, setSelectedSource] = useState<ReviewSelection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!documentId) return;
    setLoading(true);
    setError(null);
    setReview(null);
    setSelectedSource(null);
    const id = Number(documentId);

    getDocument(id)
      .then(async (doc) => {
        setDocument(doc);
        if (doc.document_type === "performance_report") {
          const facts = await getReportMeasureFacts(id);
          setReportMeasures(facts);
          return;
        }
        const nextReview = await getEvaluationReview(id);
        setReview(nextReview);
        setReportMeasures([]);
      })
      .catch((err) => {
        console.error(err);
        setError(err.response?.data?.detail || "Failed to load extraction review.");
      })
      .finally(() => setLoading(false));
  }, [documentId]);

  useEffect(() => {
    const nextSelection = initialReviewSelection(document, review);
    if (nextSelection) {
      setSelectedSource(nextSelection);
    }
  }, [document, review]);

  const rawPayload = useMemo(() => {
    if (document?.document_type === "performance_report") return reportMeasures;
    return review;
  }, [document, reportMeasures, review]);

  if (loading) {
    return <PageLoadingSpinner />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl p-4 sm:p-8">
        <Button variant="outline" onClick={() => navigate("/explore")} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Explore
        </Button>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      </div>
    );
  }

  if (!document) return null;

  if (document.document_type === "performance_report") {
    const reportGroupingCount = new Set(reportMeasures.map((m) => m.goal_title).filter(Boolean)).size;
    const reportObjectiveRefCount = new Set(reportMeasures.map((m) => m.objective_title).filter(Boolean)).size;
    const linkedReportMeasureCount = reportMeasures.filter((fact) => fact.linked_objective_id).length;

    return (
      <div className="mx-auto max-w-6xl p-4 sm:p-8">
        <Button variant="outline" onClick={() => navigate("/explore")} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Explore
        </Button>
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{document.title}</CardTitle>
            <CardDescription>
              {document.agency_name || "Agency not inferred"} | Performance Report
            </CardDescription>
          </CardHeader>
        </Card>
        <div className="mb-8 grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-5">
              <p className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Report Groupings</p>
              <p className="mt-3 text-3xl font-semibold text-foreground">
                {compactValue(reportGroupingCount, "None")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Objective References</p>
              <p className="mt-3 text-3xl font-semibold text-foreground">
                {compactValue(reportObjectiveRefCount, "None")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Report Measures</p>
              <p className="mt-3 text-3xl font-semibold text-foreground">
                {compactValue(reportMeasures.length, "None")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Linked Objectives</p>
              <p className="mt-3 text-3xl font-semibold text-foreground">
                {linkedReportMeasureCount > 0 ? `${linkedReportMeasureCount}/${reportMeasures.length}` : "0"}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!review) return null;

  const { llm_goals } = review;
  const reviewDocument = review.document;
  const mergedDocument = { ...document, ...reviewDocument };

  if (hasAcceptedFullExtraction(mergedDocument)) {
    return (
      <PlanProfile
        document={document}
        review={review}
        onBack={() => navigate("/explore")}
      />
    );
  }

  const selectedPage = selectedSource?.sourcePage;
  const selectedText = selectedSource?.highlightText || selectedSource?.title;

  return (
    <div className="h-screen overflow-hidden bg-background">
      <div className="mx-auto grid h-full max-w-[1800px] grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.85fr)]">
        <div className="min-h-0 overflow-y-auto px-3 py-4 sm:p-6 xl:pr-4">
          <div className="space-y-4 sm:space-y-6">
          <ReviewToolbar
            showRaw={showRaw}
            onBack={() => navigate("/explore")}
            onToggleRaw={() => {
              updateSearchParams({ raw: showRaw ? null : "1" });
            }}
          />

          <ReviewDocumentHeader document={mergedDocument} />

          {showRaw ? <ReviewRawPayload payload={rawPayload} /> : null}

          <div className="space-y-4">
            <ReviewDocumentContext
              document={mergedDocument}
              onSelect={setSelectedSource}
            />
            <ReviewHierarchy
              goals={llm_goals}
              onSelect={setSelectedSource}
              inlineObjectiveNumbering
            />
          </div>
          </div>
        </div>

        <div className="hidden h-screen min-h-0 border-l bg-background xl:block">
          {!mergedDocument.pdf_url && !mergedDocument.file_path ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              A verified PDF is unavailable for this edition.
            </div>
          ) : selectedSource ? (
            <PdfViewer
              documentId={document.id}
              initialPage={selectedPage}
              highlightText={selectedText}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              Select a goal or objective to open the PDF beside the review panels.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
