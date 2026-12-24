import { useParams } from "react-router-dom";

import PressReleaseReviewPanel from "@/components/press-releases/PressReleaseReviewPanel";

export default function PressReleaseAgency() {
  const { source } = useParams<{ source: string }>();
  const sourceKey = decodeURIComponent(source || "");
  return <PressReleaseReviewPanel source={sourceKey} />;
}
