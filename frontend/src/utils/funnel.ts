/**
 * Adds a `drop` percentage to each row, measured against the row directly above it in the order given.
 * Callers pass rows already in display order, so the column follows Default / Asc / Desc sorting.
 * The first row, and any row following a zero-user row, has no meaningful baseline and gets `null`.
 * Positive values are a loss; negative values are a gain.
 */
export function withAdjacentDrop<T extends { activeUsers: number }>(rows: T[]): Array<T & { drop: number | null }> {
  return rows.map((row, index) => {
    const previous = rows[index - 1];
    const drop = !previous || previous.activeUsers === 0
      ? null
      : ((previous.activeUsers - row.activeUsers) / previous.activeUsers) * 100;
    return { ...row, drop };
  });
}
