import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { PdfViewer } from "@/components/PdfViewer";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";

export interface CitationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: number;
  page?: number;
  highlightText?: string;
  documentTitle?: string;
}

export function CitationDialog({
  open,
  onOpenChange,
  documentId,
  page,
  highlightText,
  documentTitle,
}: CitationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl h-[85vh] p-0 flex flex-col overflow-hidden [&_.pdf-viewer-toolbar]:pr-14 [&>button.absolute]:right-3 [&>button.absolute]:top-2 [&>button.absolute]:z-50 [&>button.absolute]:flex [&>button.absolute]:h-8 [&>button.absolute]:w-8 [&>button.absolute]:items-center [&>button.absolute]:justify-center [&>button.absolute]:rounded-md [&>button.absolute]:border [&>button.absolute]:bg-background [&>button.absolute]:p-0 [&>button.absolute]:opacity-100">
        <VisuallyHidden>
          <DialogTitle>{documentTitle ?? "PDF Viewer"}</DialogTitle>
        </VisuallyHidden>
        <PdfViewer
          documentId={documentId}
          initialPage={page}
          highlightText={highlightText}
        />
      </DialogContent>
    </Dialog>
  );
}
