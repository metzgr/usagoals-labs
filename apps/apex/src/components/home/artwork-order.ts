const DEFAULT_MIN_THEME_DISTANCE = 2;
const MAX_SEARCH_STATES = 50_000;

type RandomSource = () => number;

function shuffle<T>(items: readonly T[], random: RandomSource): T[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }

  return shuffled;
}

export function artworkTheme(artworkUrl: string): string {
  const filename = decodeURIComponent(artworkUrl.split("/").pop() ?? artworkUrl);
  const underscoreIndex = filename.indexOf("_");
  return (underscoreIndex >= 0 ? filename.slice(0, underscoreIndex) : filename).toLowerCase();
}

export function hasThemeSpacing(
  artwork: readonly string[],
  minDistance = DEFAULT_MIN_THEME_DISTANCE
): boolean {
  if (artwork.length < 2 || minDistance < 2) return true;

  const comparisonDistance = Math.min(minDistance - 1, artwork.length - 1);
  return artwork.every((url, index) => {
    const theme = artworkTheme(url);
    for (let offset = 1; offset <= comparisonDistance; offset += 1) {
      if (artworkTheme(artwork[(index + offset) % artwork.length]) === theme) return false;
    }
    return true;
  });
}

export function arrangeArtworkByTheme(
  artwork: readonly string[],
  minDistance = DEFAULT_MIN_THEME_DISTANCE,
  random: RandomSource = Math.random
): string[] {
  if (artwork.length < 2 || minDistance < 2) return shuffle(artwork, random);

  const artworkByTheme = new Map<string, string[]>();
  artwork.forEach((url) => {
    const theme = artworkTheme(url);
    artworkByTheme.set(theme, [...(artworkByTheme.get(theme) ?? []), url]);
  });
  artworkByTheme.forEach((urls, theme) => {
    artworkByTheme.set(theme, shuffle(urls, random));
  });

  const remaining = new Map(
    [...artworkByTheme.entries()].map(([theme, urls]) => [theme, urls.length])
  );
  const themeOrder: string[] = [];
  let searchStates = 0;

  const canFollow = (theme: string) =>
    !themeOrder.slice(-(minDistance - 1)).includes(theme);

  const search = (): boolean => {
    searchStates += 1;
    if (searchStates > MAX_SEARCH_STATES) return false;
    if (themeOrder.length === artwork.length) {
      const candidateOrder = themeOrder.map((theme, index) => `${theme}_${index}`);
      return hasThemeSpacing(candidateOrder, minDistance);
    }

    const candidates = shuffle(
      [...remaining.entries()]
        .filter(([theme, count]) => count > 0 && canFollow(theme))
        .map(([theme]) => theme),
      random
    ).sort((left, right) => (remaining.get(right) ?? 0) - (remaining.get(left) ?? 0));

    for (const theme of candidates) {
      themeOrder.push(theme);
      remaining.set(theme, (remaining.get(theme) ?? 0) - 1);
      if (search()) return true;
      remaining.set(theme, (remaining.get(theme) ?? 0) + 1);
      themeOrder.pop();
    }

    return false;
  };

  if (!search()) {
    console.warn("Unable to satisfy artwork theme spacing; using a random order.");
    return shuffle(artwork, random);
  }

  return themeOrder.map((theme) => artworkByTheme.get(theme)!.pop()!);
}

export function startArtworkOrderAt(
  artwork: readonly string[],
  preferredFilename: string
): string[] {
  const preferredIndex = artwork.findIndex((url) => {
    const filename = decodeURIComponent(url.split("/").pop() ?? url);
    return filename === preferredFilename;
  });

  if (preferredIndex <= 0) return [...artwork];
  return [...artwork.slice(preferredIndex), ...artwork.slice(0, preferredIndex)];
}
