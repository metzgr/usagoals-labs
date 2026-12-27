import { useEffect, useState } from "react";

export function UsgBanner({
  collapseOnPlanScroll = false,
}: {
  collapseOnPlanScroll?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(false);
    if (!collapseOnPlanScroll) return;

    const updateFromPlanScroll = () => {
      const scrollContainers = document.querySelectorAll<HTMLElement>(
        "[data-plan-profile-scroll]",
      );
      setCollapsed(
        Array.from(scrollContainers).some((container) => container.scrollTop > 8),
      );
    };

    updateFromPlanScroll();
    document.addEventListener("scroll", updateFromPlanScroll, {
      capture: true,
      passive: true,
    });
    return () => document.removeEventListener("scroll", updateFromPlanScroll, true);
  }, [collapseOnPlanScroll]);

  return (
    <div
      className={[
        "overflow-hidden bg-foreground transition-[max-height] duration-150 motion-reduce:transition-none",
        collapsed ? "max-h-0 ease-in" : "max-h-6 ease-out",
      ].join(" ")}
    >
      <div className="h-6 overflow-hidden">
        <aside
          aria-label="Prototype notice"
          aria-hidden={collapsed}
          className="flex h-6 items-center justify-center overflow-hidden bg-foreground px-3 py-1"
        >
          <p
            className={[
              "flex items-center text-[10.5px] leading-[14px] tracking-[0.025em] text-background/90 transition-opacity duration-100 ease-out motion-reduce:transition-none motion-reduce:delay-0",
              collapsed ? "opacity-0 delay-0" : "opacity-100 delay-150",
            ].join(" ")}
          >
            <img
              className="mr-[6px] inline size-3.5 -translate-y-[0.5px]"
              src="/icons/usa-flag.svg"
              alt="U.S. flag"
            />
            A prototype from the U.S. Strategy Data Project
          </p>
        </aside>
      </div>
    </div>
  );
}
