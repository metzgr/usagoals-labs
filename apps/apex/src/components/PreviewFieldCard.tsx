import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function PreviewFieldCard({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Card
      className="rounded-none border-0 border-t border-border/70 bg-muted/60 shadow-none first:rounded-t-lg first:border-t-0 last:rounded-b-lg"
      data-preview-field-card
      data-preview-field-label={label}
    >
      <CardHeader className="flex flex-col gap-0 p-3 pb-0">
        <CardTitle
          className="font-cond text-sm font-semibold uppercase leading-5 tracking-[0.02em] text-muted-foreground"
          data-preview-field-heading
        >
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-[22px] pt-4 text-[15px] leading-[23px] text-foreground">
        {children}
      </CardContent>
    </Card>
  );
}
