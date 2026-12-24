import * as d3 from "d3";
import * as topojson from "topojson-client";
import worldTopo from "world-atlas/countries-110m.json";
import type { Feature, FeatureCollection, Geometry } from "geojson";

import { isExcludedGeography } from "./mentions-data";

export type CountryFeature = Feature<Geometry, { name: string }>;

// world-atlas ships Natural Earth 110m countries as TopoJSON (~108KB vs
// ~750KB as GeoJSON); decoded once at module load. The JSON import defeats
// topojson-client's overloads, hence the double cast.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const topo = worldTopo as any;
export const countryFeatures = (
  topojson.feature(topo, topo.objects.countries) as unknown as FeatureCollection<
    Geometry,
    { name: string }
  >
).features;

// Lowercased Natural Earth name -> [lon, lat] centroid.
const countryCentroids = new Map<string, [number, number]>(
  countryFeatures.map((feature: CountryFeature) => [
    (feature.properties?.name ?? "").toLowerCase(),
    d3.geoCentroid(feature) as [number, number],
  ])
);

// Canonical display name -> Natural Earth 110m properties.name where the
// two differ (verified against world-atlas 2.0.2).
const NE_NAME: Record<string, string> = {
  "United States": "United States of America",
  Burma: "Myanmar",
  "Democratic Republic of the Congo": "Dem. Rep. Congo",
  "Bosnia and Herzegovina": "Bosnia and Herz.",
};

// Sub-national places, cities, and broad regions -> [lon, lat]. Regions get
// approximate centroids by design (user-confirmed).
const MANUAL_COORDS: Record<string, [number, number]> = {
  "Washington, D.C.": [-77.04, 38.9],
  "Austin, TX": [-97.74, 30.27],
  "Dandridge, TN": [-83.42, 36.02],
  "Columbia, South Carolina": [-81.03, 34.0],
  "Gdańsk, Poland": [18.65, 54.35],
  "São Paulo, Brazil": [-46.63, -23.55],
  Dubrovnik: [18.09, 42.65],
  Kinshasa: [15.32, -4.32],
  Goma: [29.22, -1.68],
  "Shandong Province": [118.5, 36.5],
  "South Texas": [-98.5, 27.5],
  "U.S. Southern Border": [-102.0, 29.5],
  Texas: [-99.9, 31.0],
  Florida: [-81.6, 27.8],
  California: [-119.4, 36.8],
  Oregon: [-120.55, 43.8],
  "New York": [-75.5, 43.0],
  Tennessee: [-86.4, 35.8],
  Ohio: [-82.8, 40.3],
  Midwest: [-93.1, 42.0],
  "Middle East": [45.0, 29.0],
  "Strait of Hormuz": [56.5, 26.6],
  "Latin America": [-70.0, -15.0],
  "European Union": [10.0, 50.5],
  Europe: [15.0, 50.0],
  Asia: [95.0, 35.0],
  Africa: [20.0, 5.0],
  "Gulf Cooperation Council countries": [50.0, 25.0],
};

export interface LocatedMention {
  name: string;
  count: number;
  coordinates: [number, number];
}

export interface GeoMentionResult {
  /** Placeable mentions, sorted by count descending. */
  located: LocatedMention[];
  unmappedNames: string[];
  unmappedMentionCount: number;
  excludedMentionCount: number;
}

function locateGeography(canonical: string): [number, number] | null {
  const manual = MANUAL_COORDS[canonical];
  if (manual) return manual;
  const neName = (NE_NAME[canonical] ?? canonical).toLowerCase();
  return countryCentroids.get(neName) ?? null;
}

export function resolveGeographyMentions(
  countsByCanonicalName: Map<string, number>
): GeoMentionResult {
  const located: LocatedMention[] = [];
  const unmappedNames: string[] = [];
  let unmappedMentionCount = 0;
  let excludedMentionCount = 0;
  for (const [name, count] of countsByCanonicalName) {
    if (isExcludedGeography(name)) {
      excludedMentionCount += count;
      continue;
    }
    const coordinates = locateGeography(name);
    if (coordinates) {
      located.push({ name, count, coordinates });
    } else {
      unmappedNames.push(name);
      unmappedMentionCount += count;
    }
  }
  located.sort((a, b) => b.count - a.count);
  unmappedNames.sort();
  return { located, unmappedNames, unmappedMentionCount, excludedMentionCount };
}
