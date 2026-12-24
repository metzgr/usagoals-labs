import type { FullExtractionStatus } from "@/api/client";

interface FullExtractionCompletion {
  full_extraction_status?: FullExtractionStatus;
  full_extraction_completed_at?: string;
}

export function hasAcceptedFullExtraction(
  document: FullExtractionCompletion,
): boolean {
  // A completion timestamp is historical after a failed rerun. Only the
  // currently accepted state may unlock the rich profile.
  return (
    document.full_extraction_status === "accepted" &&
    Boolean(document.full_extraction_completed_at)
  );
}
