# Bubble Chart

Generic React + D3 packed bubble chart (adapted from the Objectives-tab chart).

The component is self-contained: it does not depend on Tailwind, shadcn/ui, lucide, Astro aliases, or this repository's routing helpers. Copy this folder into another React app and install the dependencies below.

## Install

```bash
pnpm add react d3
pnpm add -D @types/react @types/d3
```

## Expected Data Shape

The default accessors expect the same structure used by the Objectives tab:

```ts
type ObjectiveProgram = {
  id: string | number;
  title: string;
  expenditure: number;
  fiscalYear?: number;
  fiscal_year?: number;
  popular_name?: string | null;
};
```

`expenditure` controls bubble size. Items with non-positive or invalid values are filtered out.

## Basic Usage

```tsx
import { BubbleChart } from "./bubble-chart";

export function ObjectivePrograms({ programs }: { programs: ObjectiveProgram[] }) {
  const totalExpenditure = programs.reduce(
    (sum, program) => sum + program.expenditure,
    0,
  );

  return (
    <BubbleChart
      data={programs}
      totalValue={totalExpenditure}
      lastUpdated="Jan 2026"
    />
  );
}
```

By default, clicking a bubble navigates to `/program/{id}/`, matching the original Objectives tab chart.

## Custom Routes

```tsx
<BubbleChart
  data={programs}
  totalValue={totalExpenditure}
  detailUrl={(program) => `/programs/${program.id}`}
/>
```

Use `onBubbleClick` instead if your app uses client-side routing:

```tsx
<BubbleChart
  data={programs}
  onBubbleClick={(program) => router.push(`/programs/${program.id}`)}
/>
```

## Custom Data Shape

If your data has the same concept but different field names, pass accessors:

```tsx
<BubbleChart
  data={items}
  getId={(item) => item.slug}
  getLabel={(item) => item.name}
  getValue={(item) => item.amount}
  getFiscalYear={(item) => item.year}
  detailUrl={(item) => `/programs/${item.slug}/`}
/>
```

## Custom Text

```tsx
<BubbleChart
  data={programs}
  valueLabel="Total Spend"
  valueDescription="reported spend"
  countDescription="Selected programs"
  totalDescription="Latest fiscal year"
  keyDescription="Each bubble is a program sized by reported spend."
  insight={({ data, totalValue, largest, formatValue }) =>
    largest
      ? `${data.length} programs total ${formatValue(totalValue)}. Largest: ${largest.title}.`
      : "No programs to display."
  }
/>
```

## Theme

The default theme matches the Objectives tab magenta chart. Override only the values you need:

```tsx
<BubbleChart
  data={programs}
  theme={{
    bubble: "#542A3F",
    highlight: "#1E1B16",
    background: "#F9F9EF",
    useTexture: true,
  }}
/>
```

## Main Props

- `data`: array of items to render.
- `totalValue`: optional total; computed from `getValue` when omitted.
- `lastUpdated`: shown in the chart key.
- `detailUrl`: returns the link used when a bubble is clicked.
- `onBubbleClick`: callback alternative to `detailUrl`.
- `getId`, `getLabel`, `getValue`, `getFiscalYear`: accessors for custom data.
- `topLabelCount`: number of largest bubbles to label, default `3`.
- `showStats`, `showLegend`, `showInsight`, `showOuterRing`: section toggles.
- `theme`: partial theme override.
