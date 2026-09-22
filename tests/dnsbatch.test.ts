import test from "node:test";
import assert from "node:assert/strict";
import { normalizeDomain, parseTypes, readDomains } from "../src/records.ts";
import { escapeField, toCsv } from "../src/csv.ts";
import type { ResolverLike } from "../src/resolve.ts";
import { mapLimit, resolveDomain } from "../src/resolve.ts";
import { parseCli } from "../src/dnsbatch.ts";

test("parseTypes keeps request order and drops duplicates", () => {
  assert.deepEqual(parseTypes("cname, A,a"), ["CNAME", "A"]);
});

test("parseTypes rejects unknown tokens", () => {
  assert.throws(() => parseTypes("A,MX"), /unsupported record type: MX/);
});

test("parseTypes rejects an empty selection", () => {
  assert.throws(() => parseTypes(" , "), /no record types selected/);
});

test("normalizeDomain lowercases and strips the trailing dot", () => {
  assert.equal(normalizeDomain("  API.Alpha.test. "), "api.alpha.test");
});

test("normalizeDomain rejects malformed input", () => {
  assert.throws(() => normalizeDomain("not a domain"), /invalid domain/);
});

test("readDomains skips comments, blanks and repeats", () => {
  const text = "# zone edit\napi.alpha.test\n\nAPI.alpha.test\nmail.alpha.test # mx host\n";
  assert.deepEqual(readDomains(text), ["api.alpha.test", "mail.alpha.test"]);
});

test("escapeField quotes separators and embedded quotes", () => {
  assert.equal(escapeField("plain"), "plain");
  assert.equal(escapeField("a,b"), '"a,b"');
  assert.equal(escapeField('say "hi"'), '"say ""hi"""');
});

test("toCsv emits a header plus one line per row", () => {
  const csv = toCsv([
    { domain: "alpha.test", type: "A", status: "ok", value: "10.0.0.1", detail: "1 answer(s)" },
  ]);
  assert.equal(csv, "domain,type,status,value,detail\nalpha.test,A,ok,10.0.0.1,1 answer(s)\n");
});

test("mapLimit keeps result order", async () => {
  const seen: number[] = [];
  const out = await mapLimit([3, 1, 2], 2, async (value) => {
    seen.push(value);
    return value * 10;
  });
  assert.deepEqual(out, [30, 10, 20]);
  assert.equal(seen.length, 3);
});

test("mapLimit never exceeds the requested width", async () => {
  let active = 0;
  let peak = 0;
  const worker = async (value: number) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return value;
  };
  await mapLimit([1, 2, 3, 4, 5, 6], 2, worker);
  assert.ok(peak <= 2);
});

test("resolveDomain reports empty and error statuses", async () => {
  const resolver: ResolverLike = {
    resolve4: async () => [],
    resolveCname: async () => {
      throw Object.assign(new Error("no cname"), { code: "ENODATA" });
    },
  };
  const rows = await resolveDomain("alpha.test", {
    types: ["A", "CNAME"],
    concurrency: 1,
    timeoutMs: 500,
    resolver,
  });
  assert.deepEqual(rows, [
    { domain: "alpha.test", type: "A", status: "empty", value: "", detail: "no answers" },
    { domain: "alpha.test", type: "CNAME", status: "error", value: "", detail: "ENODATA" },
  ]);
});

test("parseCli applies defaults and reads flags", () => {
  const options = parseCli(["domains.txt", "--types", "A", "--concurrency", "4"]);
  assert.equal(options.input, "domains.txt");
  assert.deepEqual(options.types, ["A"]);
  assert.equal(options.concurrency, 4);
  assert.equal(options.timeoutMs, 2000);
  assert.equal(options.out, null);
});

test("parseCli rejects a missing input and bad concurrency", () => {
  assert.throws(() => parseCli([]), /usage: dnsbatch/);
  assert.throws(() => parseCli(["domains.txt", "--concurrency", "0"]), /positive integer/);
  assert.throws(() => parseCli(["domains.txt", "--concurrency", "500"]), /at most 64/);
});
