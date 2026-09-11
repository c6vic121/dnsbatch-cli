import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { toCsv } from "./csv.ts";
import type { RecordType } from "./records.ts";
import { parseTypes, readDomains } from "./records.ts";
import type { ResolveOptions } from "./resolve.ts";
import { resolveAll } from "./resolve.ts";

export interface CliOptions {
  input: string;
  types: RecordType[];
  concurrency: number;
  timeoutMs: number;
  out: string | null;
}

const MAX_CONCURRENCY = 64;

const USAGE =
  "usage: dnsbatch <domains.txt> [--types A,CNAME] [--concurrency 8] [--timeout 2000] [--out file.csv]";

function positiveInt(name: string, raw: string, fallback: number): number {
  if (raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function parseCli(argv: string[]): CliOptions {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      types: { type: "string", default: "A,CNAME" },
      concurrency: { type: "string", default: "8" },
      timeout: { type: "string", default: "2000" },
      out: { type: "string" },
    },
  });
  const input = positionals[0];
  if (input === undefined) {
    throw new Error(USAGE);
  }
  const concurrency = positiveInt("--concurrency", values.concurrency ?? "", 8);
  if (concurrency > MAX_CONCURRENCY) {
    throw new Error(`--concurrency must be at most ${MAX_CONCURRENCY}`);
  }
  const timeoutMs = positiveInt("--timeout", values.timeout ?? "", 2000);
  const out = values.out !== undefined && values.out !== "" ? values.out : null;
  return { input, types: parseTypes(values.types ?? "A,CNAME"), concurrency, timeoutMs, out };
}

export async function run(options: CliOptions): Promise<string> {
  const text = await readFile(options.input, "utf8");
  const domains = readDomains(text);
  if (domains.length === 0) {
    throw new Error(`no domains found in ${options.input}`);
  }
  const resolveOptions: ResolveOptions = {
    types: options.types,
    concurrency: options.concurrency,
    timeoutMs: options.timeoutMs,
  };
  const rows = await resolveAll(domains, resolveOptions);
  const csv = toCsv(rows);
  if (options.out !== null) {
    await writeFile(options.out, csv, "utf8");
  }
  return csv;
}

export async function main(argv: string[]): Promise<number> {
  try {
    const options = parseCli(argv);
    const csv = await run(options);
    if (options.out === null) {
      process.stdout.write(csv);
    } else {
      process.stderr.write(`wrote ${options.out}\n`);
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`dnsbatch: ${message}\n`);
    return 2;
  }
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("dnsbatch.ts")) {
  const code = await main(process.argv.slice(2));
  process.exitCode = code;
}
