export function describeBreadth(value: number) {
  if (value < 33) return "Closer poses";
  if (value < 67) return "Balanced matches";
  return "Broad inspiration";
}
