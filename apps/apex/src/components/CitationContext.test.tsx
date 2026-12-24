import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";

const citationModule = vi.hoisted(() => ({ loads: 0 }));

vi.mock("@/components/CitationDialog", () => {
  citationModule.loads += 1;
  return {
    CitationDialog: ({
      documentId,
      documentTitle,
    }: {
      documentId: number;
      documentTitle?: string;
    }) => (
      <div role="dialog" aria-label={documentTitle}>
        Citation document {documentId}
      </div>
    ),
  };
});

import { CitationProvider, useCitation } from "./CitationContext";

let renderer: ReactTestRenderer | undefined;

afterEach(() => {
  renderer?.unmount();
  renderer = undefined;
});

function CitationTrigger() {
  const { showCitation } = useCitation();
  return (
    <button
      type="button"
      onClick={() =>
        showCitation({ documentId: 42, documentTitle: "Source plan" })
      }
    >
      Show citation
    </button>
  );
}

describe("CitationProvider", () => {
  it("loads the PDF dialog only after a citation is requested", async () => {
    act(() => {
      renderer = create(
        <CitationProvider>
          <CitationTrigger />
        </CitationProvider>,
      );
    });

    expect(citationModule.loads).toBe(0);
    expect(JSON.stringify(renderer!.toJSON())).not.toContain(
      "Citation document",
    );

    act(() => {
      renderer!.root.findByType("button").props.onClick();
    });

    const loadingStatus = renderer!.root.findByProps({ role: "status" });
    expect(loadingStatus.props["aria-live"]).toBe("polite");
    expect(loadingStatus.children).toEqual(["Loading document citation"]);

    await act(async () => {
      await Promise.resolve();
    });

    expect(citationModule.loads).toBe(1);
    const dialog = renderer!.root.findByProps({ role: "dialog" });
    expect(dialog.props["aria-label"]).toBe("Source plan");
    expect(dialog.children).toEqual(["Citation document ", "42"]);
  });
});
