import { describe, expect, it } from "vitest";

import {
  arrangeArtworkByTheme,
  artworkTheme,
  hasThemeSpacing,
  startArtworkOrderAt,
} from "@/components/home/artwork-order";
import artworkAssets from "virtual:artwork-manifest";

describe("artwork ordering", () => {
  it("derives a theme from the filename segment before the first underscore", () => {
    expect(artworkTheme("/artwork/government_building_large_i08.png")).toBe("government");
    expect(artworkTheme("/artwork/native%20land_large_i01.png")).toBe("native land");
  });

  it("keeps matching themes apart across the looping boundary", () => {
    const artwork = [
      "/artwork/government_one.png",
      "/artwork/government_two.png",
      "/artwork/government_three.png",
      "/artwork/hospital_one.png",
      "/artwork/hospital_two.png",
      "/artwork/energy_one.png",
      "/artwork/justice_one.png",
      "/artwork/water_one.png",
    ];

    const arranged = arrangeArtworkByTheme(artwork, 2, () => 0.42);

    expect(arranged).toHaveLength(artwork.length);
    expect([...arranged].sort()).toEqual([...artwork].sort());
    expect(hasThemeSpacing(arranged, 2)).toBe(true);
    expect(artworkTheme(arranged[0])).not.toBe(
      artworkTheme(arranged[arranged.length - 1])
    );
  });

  it("detects adjacent matching themes", () => {
    expect(
      hasThemeSpacing(
        [
          "/artwork/government_one.png",
          "/artwork/government_two.png",
          "/artwork/water_one.png",
        ],
        2
      )
    ).toBe(false);
  });

  it("spaces every theme in the current artwork manifest", () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const arranged = arrangeArtworkByTheme(artworkAssets);
      expect(hasThemeSpacing(arranged, 2)).toBe(true);
      expect([...arranged].sort()).toEqual([...artworkAssets].sort());
    }
  });

  it("rotates a valid loop to a preferred starting artwork", () => {
    const artwork = [
      "/artwork/government_one.png",
      "/artwork/map_territory_large_i01.png",
      "/artwork/hospital_one.png",
    ];

    const rotated = startArtworkOrderAt(artwork, "map_territory_large_i01.png");

    expect(rotated[0]).toBe("/artwork/map_territory_large_i01.png");
    expect([...rotated].sort()).toEqual([...artwork].sort());
    expect(hasThemeSpacing(rotated, 2)).toBe(true);
  });
});
