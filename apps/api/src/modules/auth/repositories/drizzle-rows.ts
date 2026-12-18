/** The row of an insert or update `.returning()` that must have hit one row. */
export const onlyRow = <T>(rows: readonly T[]): T => {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('Expected one row, got none');
  }
  return row;
};
