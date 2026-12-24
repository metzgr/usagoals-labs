import { useState, useCallback, useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  AlertCircle,
} from "lucide-react";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";
import { documentPdfUrl } from "@/api/client";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

const ZOOM_LEVELS = [0.75, 1, 1.25, 1.5];
const HIGHLIGHT_STYLE =
  "background: rgba(254, 240, 138, 0.38); color: transparent; -webkit-text-fill-color: transparent;";

function getTextLayer(container: HTMLDivElement | null): HTMLElement | null {
  if (!container) return null;
  return container.querySelector(
    ".react-pdf__Page__textContent, .textLayer"
  ) as HTMLElement | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function highlightSpanRange(spans: Element[], startIdx: number, endIdx: number) {
  let scrolledTo = false;
  for (let i = startIdx; i < endIdx; i++) {
    const el = spans[i] as HTMLElement;
    el.style.backgroundColor = "rgba(250, 204, 21, 0.72)";
    el.style.borderRadius = "3px";
    el.style.boxShadow = "inset 0 0 0 1px rgba(202, 138, 4, 0.55)";
    if (!scrolledTo) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      scrolledTo = true;
    }
  }
}

function renderHighlightedTextItem(itemText: string, highlightText?: string): string {
  const safeText = escapeHtml(itemText);
  if (!highlightText?.trim()) return safeText;

  const normalizedItem = normalizeSearchText(itemText);
  const normalizedHighlight = normalizeSearchText(highlightText);
  const words = normalizedHighlight.split(/\s+/).filter((word) => word.length > 2);
  const numberedPrefixMatch = normalizedHighlight.match(/^(goal|objective)\s+([0-9.]+)/i);

  if (!normalizedItem) return safeText;

  if (normalizedHighlight && normalizedItem.includes(normalizedHighlight)) {
    return `<mark data-apex-highlight="true" style="${HIGHLIGHT_STYLE}">${safeText}</mark>`;
  }

  if (numberedPrefixMatch) {
    const [, label, number] = numberedPrefixMatch;
    const numberedPrefix = `${label} ${number}`;
    if (normalizedItem.includes(numberedPrefix)) {
      return `<mark data-apex-highlight="true" style="${HIGHLIGHT_STYLE}">${safeText}</mark>`;
    }
    if (normalizedItem.length >= 6 && normalizedHighlight.includes(normalizedItem)) {
      return `<mark data-apex-highlight="true" style="${HIGHLIGHT_STYLE}">${safeText}</mark>`;
    }
    return safeText;
  }

  const matchedWords = words.filter((word) => normalizedItem.includes(word));
  if (matchedWords.length >= Math.min(words.length, 2)) {
    return `<mark data-apex-highlight="true" style="${HIGHLIGHT_STYLE}">${safeText}</mark>`;
  }

  return safeText;
}

export interface PdfViewerProps {
  documentId: number;
  initialPage?: number;
  highlightText?: string;
  pdfUrl?: string;
}

export function PdfViewer({
  documentId,
  initialPage,
  highlightText,
  pdfUrl,
}: PdfViewerProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(initialPage ?? 1);
  const [pageInput, setPageInput] = useState(String(initialPage ?? 1));
  const [zoomIndex, setZoomIndex] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<any>(null);

  const zoom = ZOOM_LEVELS[zoomIndex];
  const viewerPdfUrl = pdfUrl || documentPdfUrl(documentId);
  const activeHighlightText = highlightText;

  const goToPage = useCallback(
    (page: number) => {
      if (numPages && page >= 1 && page <= numPages) {
        setCurrentPage(page);
        setPageInput(String(page));
      }
    },
    [numPages]
  );

  const clearTextHighlights = useCallback(() => {
    const textLayer = getTextLayer(containerRef.current);
    if (!textLayer) return;
    textLayer.querySelectorAll("span").forEach((span) => {
      const el = span as HTMLElement;
      el.style.backgroundColor = "";
      el.style.borderRadius = "";
      el.style.boxShadow = "";
    });
  }, []);

  const pageMatchesSearch = useCallback(async (pdf: any, pageNumber: number, text: string) => {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const pageText = normalizeSearchText(
      textContent.items
      .map((item: any) => item.str)
      .join(" ")
    );
    const searchWords = normalizeSearchText(text).split(/\s+/).slice(0, 8);
    const matchCount = searchWords.filter((w) => pageText.includes(w)).length;
    return matchCount >= Math.min(searchWords.length, 3);
  }, []);

  const searchForText = useCallback(
    async (pdf: any, text: string, totalPages: number, preferredPage?: number) => {
      setSearching(true);

      try {
        if (preferredPage && preferredPage >= 1 && preferredPage <= totalPages) {
          try {
            if (await pageMatchesSearch(pdf, preferredPage, text)) {
              setCurrentPage(preferredPage);
              setPageInput(String(preferredPage));
              return;
            }
          } catch {
            // Fall through to full scan if preferred page lookup fails
          }
        }

        for (let i = 1; i <= totalPages; i++) {
          try {
            if (await pageMatchesSearch(pdf, i, text)) {
              setCurrentPage(i);
              setPageInput(String(i));
              return;
            }
          } catch {
            continue;
          }
        }
      } finally {
        setSearching(false);
      }
    },
    [pageMatchesSearch]
  );

  const onDocumentLoadSuccess = useCallback(
    (pdf: any) => {
      const total = pdf.numPages;
      setNumPages(total);
      setLoading(false);
      setError(null);
      pdfDocRef.current = pdf;
    },
    []
  );

  const onDocumentLoadError = useCallback(() => {
    setError("Failed to load PDF. The document may be unavailable.");
    setLoading(false);
  }, []);

  const handlePageInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const page = parseInt(pageInput, 10);
      if (!isNaN(page)) goToPage(page);
    }
  };

  const handlePageInputBlur = () => {
    const page = parseInt(pageInput, 10);
    if (!isNaN(page) && numPages && page >= 1 && page <= numPages) {
      goToPage(page);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const zoomIn = () => {
    if (zoomIndex < ZOOM_LEVELS.length - 1) setZoomIndex(zoomIndex + 1);
  };
  const zoomOut = () => {
    if (zoomIndex > 0) setZoomIndex(zoomIndex - 1);
  };

  // Highlight text in the rendered text layer
  const highlightTextOnPage = useCallback(() => {
    if (!containerRef.current) return;

    const tryHighlight = (attempt = 0) => {
      const textLayer = getTextLayer(containerRef.current);
      if (!textLayer) {
        if (attempt < 10) {
          window.setTimeout(() => tryHighlight(attempt + 1), 150);
        }
        return;
      }

      textLayer.querySelectorAll("span").forEach((span) => {
        const el = span as HTMLElement;
        el.style.backgroundColor = "";
        el.style.borderRadius = "";
        el.style.boxShadow = "";
      });

      const renderedHighlight = textLayer.querySelector("[data-apex-highlight='true']") as HTMLElement | null;
      if (renderedHighlight) {
        renderedHighlight.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      if (!activeHighlightText) return;

      const spans = textLayer.querySelectorAll("span");
      if (spans.length === 0) return;

      const spanList = Array.from(spans);
      const searchText = normalizeSearchText(activeHighlightText);
      const words = searchText.split(/\s+/).filter((w) => w.length > 2);

      let exactStart = -1;
      let exactEnd = -1;
      let bestStart = -1;
      let bestEnd = -1;
      let bestScore = 0;

      for (let i = 0; i < spanList.length; i++) {
        let windowText = "";
        const maxWindow = Math.min(i + 16, spanList.length);

        for (let j = i; j < maxWindow; j++) {
          windowText += `${spanList[j].textContent || ""} `;
          const normalizedWindow = normalizeSearchText(windowText);

          if (exactStart === -1 && normalizedWindow.includes(searchText)) {
            exactStart = i;
            exactEnd = j + 1;
            break;
          }

          const score = words.filter((w) => normalizedWindow.includes(w)).length;
          if (score > bestScore) {
            bestScore = score;
            bestStart = i;
            bestEnd = j + 1;
          }
        }

        if (exactStart !== -1) {
          break;
        }
      }

      if (exactStart !== -1 && exactEnd !== -1) {
        highlightSpanRange(spanList, exactStart, exactEnd);
        return;
      }

      if (bestStart !== -1 && bestEnd !== -1 && bestScore >= Math.min(words.length, 2)) {
        highlightSpanRange(spanList, bestStart, bestEnd);
        return;
      }

      const wordMatches: number[] = [];
      spanList.forEach((span, index) => {
        const normalizedSpan = normalizeSearchText(span.textContent || "");
        if (!normalizedSpan) return;
        const matchedWords = words.filter((word) => normalizedSpan.includes(word));
        if (matchedWords.length > 0) {
          wordMatches.push(index);
        }
      });

      if (wordMatches.length > 0) {
        const start = Math.max(0, wordMatches[0] - 1);
        const end = Math.min(spanList.length, wordMatches[wordMatches.length - 1] + 2);
        highlightSpanRange(spanList, start, end);
      }
    };

    window.setTimeout(() => tryHighlight(0), 150);
  }, [activeHighlightText]);

  useEffect(() => {
    const pdf = pdfDocRef.current;
    if (!pdf || !numPages) return;
    const totalPages = numPages;

    let cancelled = false;

    async function syncSelection() {
      if (activeHighlightText) {
        clearTextHighlights();
        await searchForText(pdf, activeHighlightText, totalPages, initialPage);
        return;
      }

      if (!cancelled && initialPage) {
        goToPage(initialPage);
      }
    }

    void syncSelection();

    return () => {
      cancelled = true;
    };
  }, [initialPage, activeHighlightText, numPages, goToPage, searchForText, clearTextHighlights]);

  useEffect(() => {
    highlightTextOnPage();
  }, [currentPage, activeHighlightText, highlightTextOnPage]);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="pdf-viewer-toolbar grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-b px-4 py-2 flex-shrink-0">
        <div className="flex items-center gap-1">
          <Button
            variant="outline" size="icon" className="h-8 w-8"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-1 text-sm">
            <span>Page</span>
            <Input
              className="w-14 h-8 text-center text-sm"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onKeyDown={handlePageInputKeyDown}
              onBlur={handlePageInputBlur}
            />
            <span>of {numPages ?? "..."}</span>
          </div>
          <Button
            variant="outline" size="icon" className="h-8 w-8"
            onClick={() => goToPage(currentPage + 1)}
            disabled={!numPages || currentPage >= numPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {searching && (
            <div className="ml-2 flex items-center">
              <InlineLoadingSpinner className="h-3 w-3" />
            </div>
          )}
        </div>

        <div className="flex justify-center">
          <Button asChild variant="outline" className="h-8">
            <a href={viewerPdfUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" />
              Open in browser
            </a>
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={zoomOut} disabled={zoomIndex <= 0}>
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Badge variant="secondary" className="min-w-[3.5rem] justify-center">
            {Math.round(zoom * 100)}%
          </Badge>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={zoomIn} disabled={zoomIndex >= ZOOM_LEVELS.length - 1}>
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* PDF content */}
      <div
        ref={containerRef}
        className="flex flex-1 items-center justify-center overflow-auto bg-muted/30"
      >
        {error ? (
          <div className="flex flex-col items-center justify-center gap-3 p-8 text-muted-foreground">
            <AlertCircle className="h-10 w-10" />
            <p className="text-sm text-center max-w-md">{error}</p>
          </div>
        ) : (
          <Document
            file={viewerPdfUrl}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={onDocumentLoadError}
            loading={
              <div className="flex min-h-full w-full flex-1 items-center justify-center">
                <InlineLoadingSpinner />
              </div>
            }
          >
            {loading ? null : (
              <div className="p-4">
                <Page
                  key={`${currentPage}:${highlightText ?? ""}`}
                  pageNumber={currentPage}
                  scale={zoom}
                  className="shadow-lg"
                  customTextRenderer={({ str }) => renderHighlightedTextItem(str, activeHighlightText)}
                  onRenderTextLayerSuccess={highlightTextOnPage}
                  loading={
                    <div className="flex min-h-[60vh] items-center justify-center">
                      <InlineLoadingSpinner />
                    </div>
                  }
                />
              </div>
            )}
          </Document>
        )}
      </div>
    </div>
  );
}
