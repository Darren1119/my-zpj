Paige has to ingest real MasterGo design files — recognizing canvas layers as page types, fields, and components. Get recognition wrong and everything downstream (generation, specs, code) is wrong too. This piece is a method note: turn real design files into a re-runnable benchmark, then use scoring, failure buckets, and regression checks to push recognition quality forward.

## Build the Exam First {#ev-en-01}

I started out fixing recognition the way most people do: see a broken case, patch the logic, check that case. It never converges — this case passes, a previously fixed one silently regresses. So I stopped and sedimented 12 real design files into a benchmark: filter tables, forms, detail pages, dashboards, step forms, and the hardest — composite pages (table+drawer, table+modal). Every item carries assertions: page type, title, filter/field counts, component-combination checks. One command runs the whole exam and lists every failure with its reason.

## First Run: 70%, Failures in Two Buckets {#ev-en-02}

The first full run scored 70%. Failures weren't uniform — bucketed, they concentrated in two places: composite pages recognized as single pages (the drawer simply vanished), and detail pages misjudged as tables (because detail pages contain a list block too). That's the benchmark's first payoff: it turns "recognition feels flaky" into "these two page classes, this exact signal."

## The Fix: Component-Signal Routing, Not Rule Piling {#ev-en-03}

The instinctive fix is per-case special rules, but rules pile up and every new one risks breaking old cases. Instead, page-type judgment stopped relying on any single signal: a table page requires header + pagination + row actions together; drawers and modals are detected, split out, recognized separately, then merged back. After every change, the whole exam re-runs to catch whack-a-mole regressions.

## After the Benchmark: Asset and Regression Discipline {#ev-en-04}

The benchmark's value is not proving the system is done. It makes every recognition change answer to the same set of real files: did the known problem improve, and did any old capability regress? Three takeaways. Eval corpora should hunt weaknesses, not pose. Bucket failures instead of firefighting them. And a benchmark is an asset because it keeps showing which recognition cases are still unstable and which changes introduce regression risk.
