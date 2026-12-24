export function describeBreadth(value: number) {
  if (value < 34) return "Exact pose";
  if (value < 67) return "Balanced matches";
  return "Broad inspiration";
}
