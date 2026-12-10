/**
 * UPDATE ... RETURNING करने पर TypeORM कभी [rows, गिनती] लौटाता है,
 * कभी सिर्फ rows। दोनों हालत में बदली गई rows की गिनती निकालो।
 */
export function countUpdatedRows(result: unknown[]): number {
  const looksLikeRowsAndCount =
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number';

  if (looksLikeRowsAndCount) {
    return result[1] as number;
  }
  return result.length;
}
