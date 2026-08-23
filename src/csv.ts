import type { Row } from "./records.ts";

export const CSV_HEADER = "domain,type,status,value,detail";

const NEEDS_QUOTES = /[",\r\n]/;

export function escapeField(value: string): string {
  if (NEEDS_QUOTES.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatRow(row: Row): string {
  return [row.domain, row.type, row.status, row.value, row.detail]
    .map(escapeField)
    .join(",");
}

export function toCsv(rows: readonly Row[]): string {
  const lines = [CSV_HEADER];
  for (const row of rows) {
    lines.push(formatRow(row));
  }
  return `${lines.join("\n")}\n`;
}
