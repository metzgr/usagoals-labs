import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ReviewToolbar({
  showRaw,
  onBack,
  onToggleRaw,
}: {
  showRaw: boolean;
  onBack: () => void;
  onToggleRaw: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Button variant="outline" onClick={onBack}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Plans
      </Button>
      <Button variant="outline" onClick={onToggleRaw}>
        {showRaw ? "Hide Raw JSON" : "Show Raw JSON"}
      </Button>
    </div>
  );
}
