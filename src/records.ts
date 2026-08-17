export type RecordType = "A" | "CNAME";

export type RowStatus = "ok" | "empty" | "error";

export interface Row {
  domain: string;
  type: RecordType;
  status: RowStatus;
  value: string;
  detail: string;
}

const SUPPORTED: readonly RecordType[] = ["A", "CNAME"];

const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function parseTypes(input: string): RecordType[] {
  const picked = new Set<RecordType>();
  for (const chunk of input.split(",")) {
    const token = chunk.trim().toUpperCase();
    if (token === "") continue;
    if (!SUPPORTED.includes(token as RecordType)) {
      throw new Error(`unsupported record type: ${chunk.trim()}`);
    }
    picked.add(token as RecordType);
  }
  if (picked.size === 0) {
    throw new Error("no record types selected");
  }
  return [...picked];
}

export function normalizeDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase().replace(/\.+$/, "");
  if (!DOMAIN_PATTERN.test(trimmed)) {
    throw new Error(`invalid domain: ${raw.trim()}`);
  }
  return trimmed;
}

export function readDomains(text: string): string[] {
  const seen = new Set<string>();
  const domains: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const body = line.split("#")[0].trim();
    if (body === "") continue;
    const domain = normalizeDomain(body);
    if (seen.has(domain)) continue;
    seen.add(domain);
    domains.push(domain);
  }
  return domains;
}
