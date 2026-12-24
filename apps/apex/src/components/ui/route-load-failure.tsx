import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RouteLoadFailureProps {
  message: string;
  onRetry: () => void;
  title: string;
}

export function RouteLoadFailure({
  message,
  onRetry,
  title,
}: RouteLoadFailureProps) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-3xl items-center p-6">
      <Card className="w-full" role="alert">
        <CardHeader>
          <CardTitle className="font-cond">{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button type="button" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
