/** BTreeMap in Rust iterates in key order; Maps here keep insertion order, so sort when it matters. */
export function sortedEntries<V>(map: Map<string, V>): Array<[string, V]> {
  return [...map.entries()].sort((a, b) => cmp(a[0], b[0]));
}
export function sortedKeys(map: Map<string, unknown> | Set<string>): string[] {
  return [...map.keys()].sort(cmp);
}
export function sortedValues<V>(map: Map<string, V>): V[] {
  return sortedEntries(map).map(([, v]) => v);
}
export function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

