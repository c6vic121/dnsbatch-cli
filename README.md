# dnsbatch-cli

Resolve A and CNAME records for a long list of domains and emit one CSV row per answer. Written for post-migration spot checks, where a spreadsheet is easier to scan than a wall of `dig` output.

## Behaviour

- Reads one domain per line; blank lines and `#` comments are skipped
- Lowercases names and strips trailing dots before lookup
- `--types` takes a comma list and defaults to `A,CNAME`
- Runs up to `--concurrency` lookups at once (default 8, maximum 64)
- Emits `domain,type,status,value,detail`; multiple A answers are joined with `;`
- A failed lookup becomes a `status=error` row instead of ending the run

## Usage

```sh
node --experimental-strip-types src/dnsbatch.ts domains.txt --types A,CNAME --out report.csv
```

Input:

```text
# zone moved on Tuesday
api.alpha.test
mail.alpha.test
cdn.alpha.test
```

Output:

```csv
domain,type,status,value,detail
api.alpha.test,A,ok,10.0.0.11,1 answer(s)
mail.alpha.test,A,error,,ENOTFOUND
cdn.alpha.test,CNAME,ok,edge.alpha.test.,1 answer(s)
```

## Caveats

- No retry loop of its own; the resolver tries twice within `--timeout` (2000ms default)
- A missing CNAME shows up as `ENODATA` on the CNAME row, which is normal for apex names
- Only A and CNAME are queried; AAAA, TXT and MX are out of scope
- Rows keep input order, nothing is sorted

## Tests

```sh
node --experimental-strip-types --test tests/dnsbatch.test.ts
```
