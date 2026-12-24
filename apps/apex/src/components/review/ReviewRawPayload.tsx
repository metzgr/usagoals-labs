import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ReviewRawPayload({ payload }: { payload: unknown }) {
  return (
    <Card className="overflow-hidden rounded-xl shadow-none">
      <CardHeader className="p-5 pb-2">
        <CardTitle className="text-base">Raw JSON</CardTitle>
      </CardHeader>
      <CardContent className="p-5 pt-0">
        <pre className="max-h-[30rem] overflow-auto rounded-lg bg-taupe-950 p-4 text-xs text-taupe-100">
          {JSON.stringify(payload, null, 2)}
        </pre>
      </CardContent>
    </Card>
  );
}
