import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useState,
  type ReactNode,
} from "react";

const CitationDialog = lazy(() =>
  import("@/components/CitationDialog").then(({ CitationDialog: Dialog }) => ({
    default: Dialog,
  })),
);

interface CitationParams {
  documentId: number;
  page?: number;
  highlightText?: string;
  documentTitle?: string;
}

interface CitationState extends CitationParams {
  open: boolean;
}

interface CitationContextType {
  showCitation: (params: CitationParams) => void;
}

const CitationContext = createContext<CitationContextType | null>(null);

export function CitationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CitationState | null>(null);

  const showCitation = (params: CitationParams) => {
    setState({ ...params, open: true });
  };

  return (
    <CitationContext.Provider value={{ showCitation }}>
      {children}
      {state ? (
        <Suspense
          fallback={
            <span className="sr-only" role="status" aria-live="polite">
              Loading document citation
            </span>
          }
        >
          <CitationDialog
            open={state.open}
            onOpenChange={(open) =>
              setState((current) =>
                current ? { ...current, open } : null,
              )
            }
            documentId={state.documentId}
            page={state.page}
            highlightText={state.highlightText}
            documentTitle={state.documentTitle}
          />
        </Suspense>
      ) : null}
    </CitationContext.Provider>
  );
}

export function useCitation(): CitationContextType {
  const ctx = useContext(CitationContext);
  if (!ctx) {
    throw new Error("useCitation must be used within a CitationProvider");
  }
  return ctx;
}
