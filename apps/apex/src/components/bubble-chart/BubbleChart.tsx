import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import "d3-transition";

/*
Generic D3 packed bubble chart.

Required dependencies:
  pnpm add react d3 d3-transition
  pnpm add -D @types/react @types/d3

Default data shape:
  {
    id: string | number;
    title: string;
    popular_name?: string | null;
    expenditure: number;
    fiscal_year?: number;
    fiscalYear?: number;
  }

Minimal usage:
  <BubbleChart
    data={programs}
    totalValue={totalExpenditure}
    lastUpdated="Jan 2026"
  />

Custom data shape:
  <BubbleChart
    data={programs}
    getId={(program) => program.slug}
    getLabel={(program) => program.name}
    getValue={(program) => program.amount}
    getFiscalYear={(program) => program.year}
    detailUrl={(program) => `/programs/${program.slug}/`}
  />
*/

export interface DefaultBubbleDatum {
  id: string | number;
  title: string;
  popular_name?: string | null;
  expenditure: number;
  fiscal_year?: number;
  fiscalYear?: number;
  [key: string]: unknown;
}

export interface BubbleChartTheme {
  bubble: string;
  highlight: string;
  stroke: string;
  ring: string;
  /** Optional fill for the enclosing circle (defaults to none). */
  ringFill?: string;
  textOnBubble: string;
  textOnHighlight: string;
  background: string;
  cardBackground: string;
  cardBorder: string;
  text: string;
  mutedText: string;
  tooltipBackground: string;
  tooltipText: string;
  noiseColorMatrix: string;
  useTexture: boolean;
}

export interface BubbleChartInsightContext<TDatum> {
  data: TDatum[];
  totalValue: number;
  largest?: TDatum;
  smallest?: TDatum;
  formatValue: (value: number) => string;
}

export interface BubbleChartProps<
  TDatum extends Record<string, unknown> = DefaultBubbleDatum,
> {
  data: TDatum[];
  totalValue?: number;
  lastUpdated?: string;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;

  getId?: (datum: TDatum) => string | number;
  getLabel?: (datum: TDatum) => string;
  getValue?: (datum: TDatum) => number;
  getFiscalYear?: (datum: TDatum) => string | number | undefined;
  detailUrl?: (datum: TDatum) => string | undefined;
  onBubbleClick?: (datum: TDatum) => void;
  formatValue?: (value: number) => string;
  getAriaLabel?: (datum: TDatum) => string;
  selectedId?: string | number | null;

  theme?: Partial<BubbleChartTheme>;
  size?: number;
  maxChartSize?: number;
  margin?: number;
  bubblePadding?: number;
  topLabelCount?: number;
  maxLabelChars?: number;
  minimumLabelRadius?: number;
  minimumValueLabelRadius?: number;
  highlightLargest?: boolean;
  showZeroValues?: boolean;
  showStats?: boolean;
  showLegend?: boolean;
  showInsight?: boolean;
  showOuterRing?: boolean;
  animate?: boolean;
  entranceDuration?: number;

  itemSingularLabel?: string;
  itemPluralLabel?: string;
  valueLabel?: string;
  valueDescription?: string;
  countDescription?: string;
  totalDescription?: string;
  tooltipSubtitle?: (datum: TDatum) => React.ReactNode;
  keyDescription?: React.ReactNode;
  insight?:
    | React.ReactNode
    | ((context: BubbleChartInsightContext<TDatum>) => React.ReactNode);
}

export const bubbleChartTheme: BubbleChartTheme = {
  bubble: "#542A3F",
  highlight: "#1E1B16",
  stroke: "#F9F9EF",
  ring: "#1E1B16",
  textOnBubble: "#FFFFFF",
  textOnHighlight: "#FFFFFF",
  background: "#F9F9EF",
  cardBackground: "#EFE9D8",
  cardBorder: "#DDD4BD",
  text: "#1E1B16",
  mutedText: "#685F50",
  tooltipBackground: "#FFFFFF",
  tooltipText: "#1E1B16",
  noiseColorMatrix: `0 0 0 0 0.29
                     0 0 0 0 0.24
                     0 0 0 0 0.33
                     10 0 0 0 -5`,
  useTexture: true,
};

const defaultTheme = bubbleChartTheme;

const defaultGetId = (datum: Record<string, unknown>) =>
  String(datum.id ?? datum.program_id ?? datum.title ?? "");

const defaultGetLabel = (datum: Record<string, unknown>) =>
  String(datum.popular_name || datum.title || datum.name || datum.id || "");

const defaultGetValue = (datum: Record<string, unknown>) => {
  const rawValue = datum.expenditure ?? datum.value ?? datum.amount ?? 0;
  return typeof rawValue === "number" ? rawValue : Number(rawValue) || 0;
};

const defaultGetFiscalYear = (datum: Record<string, unknown>) => {
  const rawYear = datum.fiscal_year ?? datum.fiscalYear ?? datum.year;
  if (typeof rawYear === "string" || typeof rawYear === "number") {
    return rawYear;
  }
  return undefined;
};

export function formatCompactCurrency(value: number) {
  if (Math.abs(value) >= 1e9) {
    return `$${(value / 1e9).toFixed(1)}B`;
  }
  if (Math.abs(value) >= 1e6) {
    return `$${(value / 1e6).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1e3) {
    return `$${(value / 1e3).toFixed(0)}K`;
  }
  return `$${value.toLocaleString()}`;
}

export function BubbleChart<
  TDatum extends Record<string, unknown> = DefaultBubbleDatum,
>({
  data,
  totalValue,
  lastUpdated,
  className,
  style,
  ariaLabel = "Packed bubble chart",
  getId = defaultGetId as (datum: TDatum) => string | number,
  getLabel = defaultGetLabel as (datum: TDatum) => string,
  getValue = defaultGetValue as (datum: TDatum) => number,
  getFiscalYear = defaultGetFiscalYear as (
    datum: TDatum,
  ) => string | number | undefined,
  detailUrl,
  onBubbleClick,
  formatValue = (value: number) => value.toLocaleString(),
  getAriaLabel,
  selectedId,
  theme: themeOverride,
  size = 600,
  maxChartSize = 724,
  margin = 10,
  bubblePadding = 4,
  topLabelCount = 3,
  maxLabelChars = 20,
  minimumLabelRadius = 34,
  minimumValueLabelRadius = 24,
  highlightLargest = true,
  showZeroValues = false,
  showStats = true,
  showLegend = true,
  showInsight = true,
  showOuterRing = true,
  animate = true,
  entranceDuration = 800,
  itemSingularLabel = "item",
  itemPluralLabel = "items",
  valueLabel = "Total",
  valueDescription = "its value",
  countDescription,
  totalDescription,
  tooltipSubtitle,
  keyDescription,
  insight,
}: BubbleChartProps<TDatum>) {
  const svgRef = useRef<SVGSVGElement>(null);
  const rawFilterId = useId();
  const filterId = `bubble-chart-noise-${rawFilterId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [hoveredDatum, setHoveredDatum] = useState<TDatum | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const prefersReducedMotion = usePrefersReducedMotion();
  const animationEnabled = animate && !prefersReducedMotion;
  // Entry animation waits until the chart scrolls into view.
  const [hasEntered, setHasEntered] = useState(!animationEnabled);
  // One-shot: the entrance transition plays on the first in-view render
  // only — later re-renders (resize, unhide) draw statically.
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (!animationEnabled || hasEntered || !svgRef.current) {
      return;
    }
    const observer = new IntersectionObserver(
      (observations) => {
        if (observations.some((observation) => observation.isIntersecting)) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(svgRef.current);
    return () => observer.disconnect();
  }, [animationEnabled, hasEntered]);

  const theme = useMemo(
    () => ({ ...defaultTheme, ...themeOverride }),
    [themeOverride],
  );

  const chartData = useMemo(
    () =>
      [...data]
        .filter((datum) => {
          const value = getValue(datum);
          return Number.isFinite(value) && (value > 0 || (showZeroValues && value === 0));
        })
        .sort((a, b) => getValue(b) - getValue(a)),
    [data, getValue, showZeroValues],
  );

  const computedTotalValue = useMemo(
    () => totalValue ?? chartData.reduce((sum, datum) => sum + getValue(datum), 0),
    [chartData, getValue, totalValue],
  );

  const largest = chartData[0];
  const smallest = chartData[chartData.length - 1];
  const largestId =
    largest && highlightLargest ? String(getId(largest)) : undefined;
  const selectedIdString = selectedId == null ? undefined : String(selectedId);
  const fiscalYear = largest ? getFiscalYear(largest) : undefined;
  const isInteractive = Boolean(onBubbleClick || detailUrl);

  useEffect(() => {
    if (!svgRef.current) {
      return;
    }

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").interrupt();
    svg.selectAll("*").remove();

    if (!chartData.length) {
      svg
        .attr("viewBox", [0, 0, size, size])
        .attr("width", "100%")
        .attr("height", "100%");
      return;
    }

    svg
      .attr("viewBox", [0, 0, size, size])
      .attr("width", "100%")
      .attr("height", "100%")
      .style("display", "block")
      .style("margin", "0 auto");

    const pack = d3
      .pack<TDatum | { children: TDatum[] }>()
      .size([size - margin * 2, size - margin * 2])
      .padding(bubblePadding);

    const root = d3
      .hierarchy<TDatum | { children: TDatum[] }>({ children: chartData })
      .sum((datum) =>
        "children" in datum
          ? 0
          : Math.max(showZeroValues ? 1 : 0, getValue(datum as TDatum)),
      )
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const nodes = pack(root).leaves() as Array<d3.HierarchyCircularNode<TDatum>>;
    const topIds = new Set(
      chartData.slice(0, topLabelCount).map((datum) => String(getId(datum))),
    );

    if (theme.useTexture) {
      const defs = svg.append("defs");
      const filter = defs
        .append("filter")
        .attr("id", filterId)
        .attr("x", "0%")
        .attr("y", "0%")
        .attr("width", "100%")
        .attr("height", "100%");

      filter
        .append("feTurbulence")
        .attr("type", "fractalNoise")
        .attr("baseFrequency", "1.5")
        .attr("numOctaves", "3")
        .attr("stitchTiles", "stitch")
        .attr("result", "noise");

      filter
        .append("feColorMatrix")
        .attr("type", "matrix")
        .attr("values", theme.noiseColorMatrix)
        .attr("in", "noise")
        .attr("result", "coloredNoise");

      filter
        .append("feComposite")
        .attr("operator", "in")
        .attr("in", "coloredNoise")
        .attr("in2", "SourceGraphic")
        .attr("result", "compositeNoise");

      filter
        .append("feBlend")
        .attr("in", "SourceGraphic")
        .attr("in2", "compositeNoise")
        .attr("mode", "multiply");
    }

    const group = svg
      .append("g")
      .attr("transform", `translate(${margin},${margin})`);

    if (showOuterRing) {
      // Insert first so a filled disc paints behind the bubbles.
      svg
        .insert("circle", ":first-child")
        .attr("cx", size / 2)
        .attr("cy", size / 2)
        .attr("r", size / 2 - 1)
        .attr("fill", theme.ringFill ?? "none")
        .attr("stroke", theme.ring)
        .attr("stroke-width", 1);
    }

    const leaf = group
      .selectAll<SVGGElement, d3.HierarchyCircularNode<TDatum>>("g")
      .data(nodes, (node) => String(getId(node.data)))
      .join("g")
      .attr("class", "pbc-leaf")
      .attr("transform", (node) => `translate(${node.x},${node.y})`)
      .attr("role", isInteractive ? "button" : null)
      .attr("tabindex", isInteractive ? 0 : null)
      .attr("aria-pressed", (node) =>
        isInteractive && selectedIdString !== undefined
          ? String(getId(node.data)) === selectedIdString
          : null,
      )
      .attr("aria-label", (node) =>
        getAriaLabel?.(node.data) ??
        `${getLabel(node.data)}: ${formatValue(getValue(node.data))}`,
      )
      .style("cursor", isInteractive ? "pointer" : "default")
      .on("click", (_event, node) => {
        setHoveredDatum(null);
        if (onBubbleClick) {
          onBubbleClick(node.data);
          return;
        }

        const href = detailUrl?.(node.data);
        if (href && typeof window !== "undefined") {
          window.location.href = href;
        }
      })
      .on("keydown", (event, node) => {
        if (!isInteractive || (event.key !== "Enter" && event.key !== " ")) {
          return;
        }
        event.preventDefault();
        setHoveredDatum(null);
        if (onBubbleClick) {
          onBubbleClick(node.data);
          return;
        }
        const href = detailUrl?.(node.data);
        if (href && typeof window !== "undefined") {
          window.location.href = href;
        }
      })
      .on("mouseenter", function (event, node) {
        setHoveredDatum(node.data);
        setMousePosition({ x: event.clientX, y: event.clientY });

        const currentGroup = d3.select(this);
        currentGroup
          .select(".bubble-fill")
          .attr("fill", theme.highlight)
          .style("filter", null);
        currentGroup
          .select(".bubble-stroke")
          .attr("stroke", theme.highlight)
          .attr("stroke-width", 2);
        currentGroup
          .selectAll(".bubble-label")
          .style("fill", theme.textOnHighlight);
      })
      .on("mousemove", (event) => {
        setMousePosition({ x: event.clientX, y: event.clientY });
      })
      .on("mouseleave", function (_event, node) {
        setHoveredDatum(null);
        const nodeId = String(getId(node.data));
        const nodeIsEmphasized =
          nodeId === largestId || nodeId === selectedIdString;
        const nodeIsOutlined = showZeroValues && getValue(node.data) === 0;
        const currentGroup = d3.select(this);

        const fill = currentGroup
          .select(".bubble-fill")
          .attr(
            "fill",
            nodeIsEmphasized
              ? theme.highlight
              : nodeIsOutlined
                ? "none"
                : theme.bubble,
          );

        if (nodeIsEmphasized || nodeIsOutlined || !theme.useTexture) {
          fill.style("filter", null);
        } else {
          fill.style("filter", `url(#${filterId})`);
        }

        currentGroup
          .select(".bubble-stroke")
          .attr("stroke", nodeIsEmphasized ? theme.highlight : theme.stroke)
          .attr("stroke-width", nodeIsOutlined ? 1.5 : 1);
        currentGroup
          .selectAll(".bubble-label")
          .style(
            "fill",
            nodeIsEmphasized ? theme.textOnHighlight : theme.textOnBubble,
          );
      });

    leaf
      .append("title")
      .text(
        (node) =>
          getAriaLabel?.(node.data) ??
          `${getLabel(node.data)}: ${formatValue(getValue(node.data))}`,
      );

    const shouldAnimate =
      animationEnabled && hasEntered && !hasAnimatedRef.current;
    if (shouldAnimate) hasAnimatedRef.current = true;
    const startHidden = animationEnabled && !hasEntered;

    const fillCircles = leaf
      .append("circle")
      .attr("class", "bubble-fill")
      .attr("r", startHidden || shouldAnimate ? 0 : (node) => node.r)
      .attr("fill", (node) => {
        const nodeId = String(getId(node.data));
        if (nodeId === largestId || nodeId === selectedIdString) {
          return theme.highlight;
        }
        return showZeroValues && getValue(node.data) === 0
          ? "none"
          : theme.bubble;
      })
      .attr("stroke", "none")
      .style("filter", (node) => {
        const nodeId = String(getId(node.data));
        return nodeId === largestId ||
          nodeId === selectedIdString ||
          (showZeroValues && getValue(node.data) === 0) ||
          !theme.useTexture
          ? null
          : `url(#${filterId})`;
      });

    const strokeCircles = leaf
      .append("circle")
      .attr("class", "bubble-stroke")
      .attr("r", startHidden || shouldAnimate ? 0 : (node) => node.r)
      .attr("fill", "none")
      .attr("stroke", (node) => {
        const nodeId = String(getId(node.data));
        return nodeId === largestId || nodeId === selectedIdString
          ? theme.highlight
          : theme.stroke;
      })
      .attr("stroke-width", (node) =>
        showZeroValues && getValue(node.data) === 0 ? 1.5 : 1,
      )
      .style("pointer-events", "none");

    if (shouldAnimate) {
      fillCircles
        .transition()
        .duration(entranceDuration)
        .ease(d3.easeCubicOut)
        .delay((_node, index) => Math.min(index * 10, 120))
        .attr("r", (node) => node.r);

      strokeCircles
        .transition()
        .duration(entranceDuration)
        .ease(d3.easeCubicOut)
        .delay((_node, index) => Math.min(index * 10, 120))
        .attr("r", (node) => node.r);
    }

    const labelNodes = leaf.filter(
      (node) =>
        topIds.has(String(getId(node.data))) &&
        node.r >= minimumLabelRadius &&
        fitLabelLength(node.r, maxLabelChars) >= 2,
    );

    labelNodes
      .append("text")
      .attr("class", "bubble-label")
      .attr("dy", (node) =>
        node.r >= minimumValueLabelRadius ? "-0.35em" : "0.32em",
      )
      .style("text-anchor", "middle")
      .style("font-size", (node) =>
        String(getId(node.data)) === largestId ? "15px" : "12px",
      )
      .style("font-weight", "700")
      .style("fill", (node) =>
        String(getId(node.data)) === largestId ||
        String(getId(node.data)) === selectedIdString
          ? theme.textOnHighlight
          : theme.textOnBubble,
      )
      .style("pointer-events", "none")
      .style("opacity", startHidden || shouldAnimate ? 0 : 1)
      .text((node) =>
        truncateLabel(getLabel(node.data), fitLabelLength(node.r, maxLabelChars)),
      )
      .transition()
      .delay(shouldAnimate ? entranceDuration + 80 : 0)
      .style("opacity", startHidden ? 0 : 1);

    labelNodes
      .filter((node) => node.r >= minimumValueLabelRadius)
      .append("text")
      .attr("class", "bubble-label")
      .attr("dy", "0.95em")
      .style("text-anchor", "middle")
      .style("font-family", "franklin-gothic, sans-serif")
      .style("font-size", "10px")
      .style("font-weight", "500")
      .style("fill", (node) =>
        String(getId(node.data)) === largestId ||
        String(getId(node.data)) === selectedIdString
          ? theme.textOnHighlight
          : theme.textOnBubble,
      )
      .style("pointer-events", "none")
      .style("opacity", startHidden || shouldAnimate ? 0 : 0.8)
      .text((node) => formatValue(getValue(node.data)))
      .transition()
      .delay(shouldAnimate ? entranceDuration + 80 : 0)
      .style("opacity", startHidden ? 0 : 0.8);

    return () => {
      svg.selectAll("*").interrupt();
    };
  }, [
    animationEnabled,
    hasEntered,
    bubblePadding,
    chartData,
    detailUrl,
    entranceDuration,
    filterId,
    formatValue,
    getAriaLabel,
    getId,
    getLabel,
    getValue,
    isInteractive,
    largestId,
    margin,
    maxLabelChars,
    minimumLabelRadius,
    minimumValueLabelRadius,
    onBubbleClick,
    selectedIdString,
    showOuterRing,
    showZeroValues,
    size,
    theme,
    topLabelCount,
  ]);

  const rootStyle = {
    ...style,
    "--pbc-max-chart-size": `${maxChartSize}px`,
    "--pbc-background": theme.background,
    "--pbc-card-background": theme.cardBackground,
    "--pbc-card-border": theme.cardBorder,
    "--pbc-text": theme.text,
    "--pbc-muted-text": theme.mutedText,
    "--pbc-tooltip-background": theme.tooltipBackground,
    "--pbc-tooltip-text": theme.tooltipText,
    "--pbc-bubble": theme.bubble,
    "--pbc-highlight": theme.highlight,
  } as React.CSSProperties;

  const renderedKeyDescription =
    keyDescription ??
    buildDefaultKeyDescription({
      fiscalYear,
      itemSingularLabel,
      lastUpdated,
      valueDescription,
    });

  const renderedInsight =
    typeof insight === "function"
      ? insight({
          data: chartData,
          totalValue: computedTotalValue,
          largest,
          smallest,
          formatValue,
        })
      : (insight ??
        buildDefaultInsight({
          chartData,
          detailUrl,
          fiscalYear,
          formatValue,
          getLabel,
          getValue,
          itemPluralLabel,
          largest,
          smallest,
          totalValue: computedTotalValue,
        }));

  return (
    <section
      className={["bubble-chart", className].filter(Boolean).join(" ")}
      style={rootStyle}
    >
      <style>{bubbleChartCss}</style>

      {showStats && (
        <aside className="pbc-stats" aria-label="Chart summary">
          <div className="pbc-card">
            <h3>{capitalize(itemPluralLabel)}</h3>
            <div className="pbc-stat-value">{chartData.length}</div>
            {countDescription ? (
              <div className="pbc-card-caption">{countDescription}</div>
            ) : null}
          </div>

          <div className="pbc-card">
            <h3>{valueLabel}</h3>
            <div className="pbc-stat-value">
              {formatValue(computedTotalValue)}
            </div>
            {totalDescription ? (
              <div className="pbc-card-caption">{totalDescription}</div>
            ) : null}
          </div>
        </aside>
      )}

      <div className="pbc-stage">
        <div className="pbc-svg-frame">
          <svg ref={svgRef} className="pbc-svg" role="img" aria-label={ariaLabel} />

          {hoveredDatum && (
            <div
              className="pbc-tooltip"
              style={{ left: mousePosition.x, top: mousePosition.y }}
            >
              <div className="pbc-tooltip-title">{getLabel(hoveredDatum)}</div>
              <div className="pbc-tooltip-sub">
                {tooltipSubtitle
                  ? tooltipSubtitle(hoveredDatum)
                  : formatValue(getValue(hoveredDatum))}
              </div>
            </div>
          )}
        </div>
      </div>

      {showLegend && (
        <aside className="pbc-legend" aria-label="Chart legend">
          <div>
            <div className="pbc-heading-row">
              <span className="pbc-swatch-stack" aria-hidden="true">
                <span className="pbc-swatch pbc-swatch-main" />
                <span className="pbc-swatch pbc-swatch-highlight" />
              </span>
              <h3>Key</h3>
            </div>
            <p>{renderedKeyDescription}</p>
          </div>

          {showInsight && (
            <div>
              <div className="pbc-heading-row">
                <span className="pbc-insight-mark" aria-hidden="true">
                  i
                </span>
                <h3>Insight</h3>
              </div>
              <p>{renderedInsight}</p>
            </div>
          )}
        </aside>
      )}
    </section>
  );
}

function buildDefaultKeyDescription({
  fiscalYear,
  itemSingularLabel,
  lastUpdated,
  valueDescription,
}: {
  fiscalYear?: string | number;
  itemSingularLabel: string;
  lastUpdated?: string;
  valueDescription: string;
}) {
  return (
    <>
      Each bubble is a {itemSingularLabel} sized by {valueDescription}
      {fiscalYear ? ` in FY ${fiscalYear}` : ""}
      {lastUpdated ? `, as of ${lastUpdated}` : ""}.
    </>
  );
}

function buildDefaultInsight<TDatum extends Record<string, unknown>>({
  chartData,
  detailUrl,
  fiscalYear,
  formatValue,
  getLabel,
  getValue,
  itemPluralLabel,
  largest,
  smallest,
  totalValue,
}: {
  chartData: TDatum[];
  detailUrl?: (datum: TDatum) => string | undefined;
  fiscalYear?: string | number;
  formatValue: (value: number) => string;
  getLabel: (datum: TDatum) => string;
  getValue: (datum: TDatum) => number;
  itemPluralLabel: string;
  largest?: TDatum;
  smallest?: TDatum;
  totalValue: number;
}) {
  if (!largest) {
    return "No positive values to display.";
  }

  const largestHref = detailUrl?.(largest);
  const largestLabel = getLabel(largest);
  const smallestHref = smallest ? detailUrl?.(smallest) : undefined;
  const smallestLabel = smallest ? getLabel(smallest) : undefined;

  return (
    <>
      {chartData.length} {itemPluralLabel} with a combined{" "}
      {formatValue(totalValue)}
      {fiscalYear ? ` in FY ${fiscalYear}` : ""}. The largest is{" "}
      {largestHref ? <a href={largestHref}>{largestLabel}</a> : largestLabel} (
      {formatValue(getValue(largest))}).
      {smallest && smallest !== largest ? (
        <>
          {" "}
          The smallest is{" "}
          {smallestHref ? (
            <a href={smallestHref}>{smallestLabel}</a>
          ) : (
            smallestLabel
          )}{" "}
          ({formatValue(getValue(smallest))}).
        </>
      ) : null}
    </>
  );
}

function truncateLabel(label: string, maxLength: number) {
  if (label.length <= maxLength) {
    return label;
  }
  return `${label.slice(0, Math.max(1, maxLength - 1))}…`;
}

function fitLabelLength(radius: number, maxLabelChars: number) {
  // Conservative chars-per-radius so labels keep a buffer from the edge.
  return Math.min(maxLabelChars, Math.floor(radius / 4.5));
}

function capitalize(value: string) {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && "matchMedia" in window
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || !("matchMedia" in window)) {
      return;
    }
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  return prefersReducedMotion;
}

const bubbleChartCss = `
.bubble-chart {
  background: var(--pbc-background);
  color: var(--pbc-text);
  display: flex;
  gap: 32px;
  margin-block: 0 48px;
  width: 100%;
  font-family: franklin-gothic, system-ui, sans-serif;
}

.bubble-chart .bubble-label {
  font-family: franklin-gothic-condensed, sans-serif;
}

.pbc-stats {
  display: flex;
  flex: 0 0 196px;
  flex-direction: column;
  gap: 12px;
}

.pbc-card {
  background: var(--pbc-card-background);
  border: 1px solid var(--pbc-card-border);
  padding: 24px;
}

.pbc-card h3,
.pbc-legend h3 {
  color: var(--pbc-text);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  margin: 0;
}

.pbc-stat-value {
  color: var(--pbc-text);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.1;
  margin-top: 8px;
}

.pbc-card-caption,
.pbc-legend p,
.pbc-tooltip-row {
  color: var(--pbc-muted-text);
  font-size: 12px;
  line-height: 1.55;
}

.pbc-card-caption {
  margin-top: 2px;
}

.pbc-stage {
  align-items: center;
  display: flex;
  flex: 1 1 auto;
  justify-content: center;
  min-width: 0;
}

.pbc-svg-frame {
  align-items: center;
  aspect-ratio: 1;
  display: flex;
  justify-content: center;
  max-width: var(--pbc-max-chart-size);
  position: relative;
  width: 100%;
}

.pbc-svg {
  display: block;
  height: 100%;
  width: 100%;
}

.pbc-leaf:focus {
  outline: none;
}

.pbc-leaf:focus-visible .bubble-stroke {
  stroke: var(--pbc-highlight);
  stroke-width: 3px;
}

.bubble-fill,
.bubble-stroke,
.bubble-label {
  transition: fill 90ms cubic-bezier(0.2, 0, 0, 1), stroke 90ms cubic-bezier(0.2, 0, 0, 1);
}

.pbc-tooltip {
  background: var(--pbc-tooltip-background);
  border: 1px solid var(--pbc-card-border);
  border-radius: 6px;
  box-shadow:
    0 4px 6px -1px rgb(0 0 0 / 10%),
    0 2px 4px -2px rgb(0 0 0 / 10%);
  color: var(--pbc-tooltip-text);
  left: 0;
  max-width: min(280px, calc(100vw - 32px));
  padding: 12px;
  pointer-events: none;
  position: fixed;
  top: 0;
  transform: translate(-50%, calc(-100% - 10px));
  z-index: 50;
}

.pbc-tooltip-title {
  color: var(--pbc-tooltip-text);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}

.pbc-tooltip-sub {
  color: var(--pbc-tooltip-text);
  font-size: 11px;
  line-height: 1.35;
  margin-top: 4px;
  opacity: 0.7;
}

.pbc-legend {
  display: flex;
  flex: 0 0 256px;
  flex-direction: column;
  gap: 32px;
  padding-top: 24px;
}

.pbc-legend p {
  margin: 8px 0 0;
}

.pbc-legend a {
  color: var(--pbc-text);
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
}

.pbc-heading-row {
  align-items: center;
  display: flex;
  gap: 8px;
}

.pbc-swatch-stack {
  display: flex;
  margin-left: 2px;
}

.pbc-swatch {
  border: 1.5px solid var(--pbc-background);
  border-radius: 999px;
  display: block;
  height: 20px;
  width: 20px;
}

.pbc-swatch + .pbc-swatch {
  margin-left: -8px;
}

.pbc-swatch-main {
  background: var(--pbc-bubble);
}

.pbc-swatch-highlight {
  background: var(--pbc-highlight);
}

.pbc-insight-mark {
  align-items: center;
  border: 1px solid var(--pbc-text);
  border-radius: 999px;
  color: var(--pbc-text);
  display: inline-flex;
  font-size: 11px;
  font-weight: 700;
  height: 16px;
  justify-content: center;
  line-height: 1;
  width: 16px;
}

@media (max-width: 920px) {
  .bubble-chart {
    flex-direction: column;
    gap: 24px;
  }

  .pbc-stats {
    flex-basis: auto;
    flex-direction: row;
    width: 100%;
  }

  .pbc-card {
    flex: 1 1 0;
  }

  .pbc-legend {
    flex-basis: auto;
    padding-top: 0;
    width: 100%;
  }
}

@media (max-width: 560px) {
  .pbc-stats {
    flex-direction: column;
  }

  .pbc-card {
    padding: 18px;
  }

  .pbc-tooltip {
    transform: translate(-50%, calc(-100% - 8px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .bubble-fill,
  .bubble-stroke,
  .bubble-label {
    transition: none;
  }
}
`;
