// A joined to-one relationship can arrive as a row or as a singleton array.
export function relatedRow<T>(value: T | T[] | null): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}
