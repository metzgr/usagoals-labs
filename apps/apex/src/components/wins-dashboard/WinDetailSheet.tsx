import { ExternalLink } from "lucide-react";

import type { PressReleaseWinItem } from "@/api/client";
import { PlanRelationshipCard } from "@/components/PlanRelationshipCard";
import { PreviewFieldCard } from "@/components/PreviewFieldCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function formatDate(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function WinSourceBanner({
  publishedAt,
  sourceTitle,
}: {
  publishedAt?: string | null;
  sourceTitle: string;
}) {
  const date = formatDate(publishedAt);
  const bannerText = [date, sourceTitle].filter(Boolean).join(" · ");

  return (
    <SheetDescription
      className="!-mx-6 !mt-4 min-w-0 overflow-hidden whitespace-nowrap border-y border-taupe-400/70 px-6 py-2.5 font-cond text-xs font-semibold uppercase tracking-[0.02em] text-muted-foreground"
      aria-label={bannerText}
      title={bannerText}
      data-win-source-banner
    >
      <span className="block truncate">
        {date ? <span>{date}</span> : null}
        {date && sourceTitle ? (
          <span
            aria-hidden="true"
            className="relative -top-px mx-2 inline-block size-1 rounded-full bg-foreground align-middle"
          />
        ) : null}
        <span>{sourceTitle}</span>
      </span>
    </SheetDescription>
  );
}

export function WinEvidenceTable({
  sourceUrl,
  snippets,
}: {
  sourceUrl: string;
  snippets: string[];
}) {
  if (snippets.length === 0) return null;

  return (
    <section aria-labelledby="win-key-quotes" data-win-evidence-table>
      <h3 id="win-key-quotes" className="sr-only">
        Press release key quotes
      </h3>
      <Table className="table-fixed border-t-2 border-foreground text-left text-[13px] leading-5">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-auto px-0 py-2 font-cond text-[11px] font-semibold uppercase tracking-[0.02em] text-muted-foreground">
              <span className="block truncate" title="From press release">
                From press release
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {snippets.map((snippet, index) => {
            const quote = snippet.replace(/^[-•]\s*/, "").trim();
            return (
              <TableRow key={`${index}:${quote}`} className="hover:bg-transparent">
                <TableCell className="w-full px-0 py-3 align-top">
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-sm font-serif text-sm font-medium italic leading-6 text-foreground/75 no-underline decoration-1 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:underline"
                  >
                    “{quote}”
                  </a>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

export function WinMentionTagCloud({ mentions }: { mentions: string[] }) {
  const uniqueMentions = [
    ...mentions
      .map((mention) => mention.trim())
      .filter(Boolean)
      .reduce((deduplicated, mention) => {
        const key = mention.toLocaleLowerCase();
        if (!deduplicated.has(key)) deduplicated.set(key, mention);
        return deduplicated;
      }, new Map<string, string>())
      .values(),
  ];
  if (uniqueMentions.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5" data-win-mention-tags>
      {uniqueMentions.map((mention) => (
        <Badge
          key={mention.toLocaleLowerCase()}
          variant="outline"
          className="rounded-full px-2 py-0 text-xs font-medium leading-5 text-foreground"
        >
          {mention}
        </Badge>
      ))}
    </div>
  );
}

export function WinDetailContent({ win }: { win: PressReleaseWinItem }) {
  const mentions = [
    ...(win.geographies ?? []).map((item) => item.geography),
    ...(win.populations ?? []).map((item) => item.population),
  ];

  return (
    <>
      <SheetHeader className="space-y-3 p-6 pb-0 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Win</Badge>
        </div>
        <SheetTitle className="!mt-4 font-manuka text-5xl font-bold leading-[1.1] text-foreground">
          {win.win_title || win.press_release_title}
        </SheetTitle>
        <WinSourceBanner
          publishedAt={win.press_release_published_at}
          sourceTitle={win.press_release_title}
        />
      </SheetHeader>

      <div className="flex flex-1 flex-col gap-6 p-6">
        <section
          aria-label="Win details"
          data-preview-field-stack
          className="flex flex-col gap-0"
        >
          <PreviewFieldCard label="Bottom Line Up Front">
            <p className="whitespace-pre-wrap break-words">
              {win.win_description}
            </p>
          </PreviewFieldCard>
          <PreviewFieldCard label="Alignment">
            <PlanRelationshipCard
              goalNumber={win.goal_number}
              goalTitle={win.goal_title}
              objectiveNumber={win.objective_number}
              objectiveTitle={win.objective_title}
              rationale={win.rationale}
            />
          </PreviewFieldCard>
          {(win.key_stats ?? []).length > 0 ? (
            <PreviewFieldCard label="Key Stats">
              <ul className="flex flex-col gap-2.5 px-4">
                {win.key_stats.map((item) => (
                  <li key={item.id} className="flex items-start gap-3">
                    <span aria-hidden="true" className="shrink-0 text-[10px] leading-[23px]">
                      ▶
                    </span>
                    <span className="min-w-0 whitespace-pre-wrap break-words">
                      {item.stat}
                    </span>
                  </li>
                ))}
              </ul>
            </PreviewFieldCard>
          ) : null}
          <PreviewFieldCard label="Mentions">
            <WinMentionTagCloud mentions={mentions} />
          </PreviewFieldCard>
        </section>

        <WinEvidenceTable
          sourceUrl={win.press_release_url}
          snippets={win.evidence_snippets ?? []}
        />
      </div>

      <SheetFooter className="sticky bottom-0 border-t bg-background p-4">
        <Button asChild type="button" className="w-full gap-2 text-base font-medium">
          <a href={win.press_release_url} target="_blank" rel="noreferrer">
            Go to press release
            <ExternalLink data-icon="inline-end" aria-hidden="true" />
          </a>
        </Button>
      </SheetFooter>
    </>
  );
}

/** Right-hand drawer with a win's summary and supporting press release. */
export function WinDetailSheet({
  win,
  onOpenChange,
}: {
  win: PressReleaseWinItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!win) return <Sheet open={false} onOpenChange={onOpenChange} />;

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl"
      >
        <WinDetailContent win={win} />
      </SheetContent>
    </Sheet>
  );
}
