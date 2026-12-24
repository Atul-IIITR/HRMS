/** Escape user input before using it inside a RegExp (prevents ReDoS / injection via search). */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
