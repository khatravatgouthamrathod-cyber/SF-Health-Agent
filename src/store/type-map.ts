import { ident } from './duckdb.js';

/** Salesforce describe type to DuckDB column type (ARCHITECTURE.md §8.2). */
export function duckType(sfType: string): string {
  switch (sfType) {
    case 'boolean':
      return 'BOOLEAN';
    case 'int':
      return 'BIGINT';
    case 'double':
    case 'currency':
    case 'percent':
      return 'DOUBLE';
    case 'date':
      return 'DATE';
    case 'datetime':
      return 'TIMESTAMP';
    default:
      // id, reference, string, picklist, multipicklist, textarea, email, phone, url, ...
      return 'VARCHAR';
  }
}

/**
 * SQL that casts a raw text column to its typed form, named after the field in lowercase.
 * Datetimes arrive as 2024-01-31T12:00:00.000Z and are stored as UTC TIMESTAMP.
 */
export function castColumn(field: string, sfType: string): string {
  const col = ident(field);
  const type = duckType(sfType);
  const target = ident(field.toLowerCase());
  if (type === 'VARCHAR') return `${col} AS ${target}`;
  if (type === 'TIMESTAMP') {
    return `CAST(rtrim(replace(${col}, 'T', ' '), 'Z') AS TIMESTAMP) AS ${target}`;
  }
  return `CAST(${col} AS ${type}) AS ${target}`;
}
