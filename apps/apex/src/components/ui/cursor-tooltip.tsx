import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEventHandler,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

type TooltipTriggerElement = HTMLAnchorElement | HTMLButtonElement;

type CursorTooltipTriggerProps = {
  "aria-describedby": string | undefined;
  onPointerEnter: PointerEventHandler<TooltipTriggerElement>;
  onPointerMove: PointerEventHandler<TooltipTriggerElement>;
  onPointerLeave: PointerEventHandler<TooltipTriggerElement>;
  onPointerCancel: PointerEventHandler<TooltipTriggerElement>;
};

export function CursorTooltip({
  content,
  children,
  delayDuration = 300,
  className,
}: {
  content: ReactNode;
  children: (triggerProps: CursorTooltipTriggerProps) => ReactNode;
  delayDuration?: number;
  className?: string;
}) {
  const tooltipId = useId();
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const pointerPosition = useRef({ x: 0, y: 0 });
  const timer = useRef<number | null>(null);

  const clearTooltip = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    setPosition(null);
  };

  useEffect(
    () => () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
      }
    },
    []
  );

  const handlePointerEnter: PointerEventHandler<TooltipTriggerElement> = (event) => {
    pointerPosition.current = { x: event.clientX + 12, y: event.clientY + 12 };
    timer.current = window.setTimeout(() => {
      setPosition(pointerPosition.current);
      timer.current = null;
    }, delayDuration);
  };

  const handlePointerMove: PointerEventHandler<TooltipTriggerElement> = (event) => {
    pointerPosition.current = { x: event.clientX + 12, y: event.clientY + 12 };
    setPosition((current) => (current ? pointerPosition.current : current));
  };

  const triggerProps: CursorTooltipTriggerProps = {
    "aria-describedby": position ? tooltipId : undefined,
    onPointerEnter: handlePointerEnter,
    onPointerMove: handlePointerMove,
    onPointerLeave: clearTooltip,
    onPointerCancel: clearTooltip,
  };

  return (
    <>
      {children(triggerProps)}
      {position && typeof document !== "undefined"
        ? createPortal(
            <div
              id={tooltipId}
              role="tooltip"
              className={cn(
                "pointer-events-none fixed z-50 rounded border border-muted bg-foreground px-3 py-1.5 text-sm text-background shadow-md animate-in fade-in-0 zoom-in-95",
                className
              )}
              style={{ left: position.x, top: position.y }}
            >
              {content}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
