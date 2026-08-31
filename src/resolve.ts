import { Resolver } from "node:dns/promises";
import type { RecordType, Row } from "./records.ts";

export interface ResolverLike {
  resolve4(domain: string): Promise<string[]>;
  resolveCname(domain: string): Promise<string[]>;
}

export interface ResolveOptions {
  types: RecordType[];
  concurrency: number;
  timeoutMs: number;
  resolver?: ResolverLike;
}

export function createResolver(timeoutMs: number): ResolverLike {
  return new Resolver({ timeout: timeoutMs, tries: 2 });
}

export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const width = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;
  const runners: Promise<void>[] = [];
  for (let slot = 0; slot < width; slot += 1) {
    runners.push(
      (async () => {
        while (true) {
          const index = cursor;
          cursor += 1;
          if (index >= items.length) return;
          results[index] = await worker(items[index], index);
        }
      })(),
    );
  }
  await Promise.all(runners);
  return results;
}

function describeError(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) return code;
  }
  return error instanceof Error ? error.message : "lookup failed";
}

async function lookup(resolver: ResolverLike, domain: string, type: RecordType): Promise<Row> {
  try {
    const answers =
      type === "A" ? await resolver.resolve4(domain) : await resolver.resolveCname(domain);
    if (answers.length === 0) {
      return { domain, type, status: "empty", value: "", detail: "no answers" };
    }
    return {
      domain,
      type,
      status: "ok",
      value: answers.join(";"),
      detail: `${answers.length} answer(s)`,
    };
  } catch (error) {
    return { domain, type, status: "error", value: "", detail: describeError(error) };
  }
}

export async function resolveDomain(domain: string, options: ResolveOptions): Promise<Row[]> {
  const resolver = options.resolver ?? createResolver(options.timeoutMs);
  const rows: Row[] = [];
  for (const type of options.types) {
    rows.push(await lookup(resolver, domain, type));
  }
  return rows;
}

export async function resolveAll(
  domains: readonly string[],
  options: ResolveOptions,
): Promise<Row[]> {
  const groups = await mapLimit(domains, options.concurrency, (domain) =>
    resolveDomain(domain, options),
  );
  return groups.flat();
}
