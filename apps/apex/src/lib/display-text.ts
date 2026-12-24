/** Capitalize only the first letter for display without normalizing source text. */
export function capitalizeInitial(value: string): string {
  return value.replace(/[A-Za-z]/, (letter) => letter.toUpperCase());
}
