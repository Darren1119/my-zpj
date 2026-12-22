This piece records one concrete trap from Paige's evals: scenarios that generated zero pages could still make coverage, legality, and faithfulness look healthy. That forced a more honest order of measurement: first ask whether anything was produced, then whether the artifact is useful, and only then talk about user-level metrics.

## Three Layers of "Helping" {#mx-en-01}

I first tended to check only one layer: either "did it run" or "do the metrics look good." Both can lie. I split it into three: **L1 system health** (are outputs legal, are illegal ops intercepted), **L2 artifact usefulness** (faithfulness to the PRD, gap closure, language consistency, content depth), and **L3 user-level value** (task success, human takeover rate, retention, which I currently cannot measure and label honestly as such).

## The Trap: Zero Output, Healthy-looking Metrics {#mx-en-02}

I built a 10-scenario corpus, deliberately spread across domains, formats and difficulty — eval corpora should hunt for weaknesses, not pose for photos. The deterministic planner's aggregate metrics looked great on first run: legality 1, faithfulness 1, coverage 1. Then per-scenario: five colloquial PRDs produced *zero pages*, while the quality metrics still looked fine. No pages means no illegal pages, no missed gaps, nothing to check faithfulness against. The product had failed on half the inputs and the dashboard did not expose it. The fix: floor metrics that precede all quality metrics — **produced_rate** (did it make anything) and **useful_rate** (made + legal + faithful + no fabrication), with quality metrics averaged only over scenarios that actually produced. The deterministic planner's true face: produced_rate 0.4.

## What the A/B Actually Said {#mx-en-03}

Same corpus, two configs: deterministic planner vs. full LLM-backed Paige. The LLM took produced_rate from 0.4 to 1.0 — colloquial PRDs are what the real world writes, and only the model reads them. But it introduced two real problems that the metrics caught on the spot: hallucination 0.6 (given "build a backend to manage some data," it invented four pages I never asked for — caught by the faithfulness extra-signal) and language consistency 0.76 (seven untranslated Chinese leftovers — caught by an invariant). Failure buckets turned both into next sprint's work orders. That's what evals are for: not handing out awards, but pointing at what to fix next.

## The Layer I Can't Measure Yet {#mx-en-04}

Everything above is a proxy metric on synthetic corpora. The real layer needs real users and real methods: instrumented task success, takeover rate via edit distance, time-to-deliverable, retention; collected through staged rollouts with control groups, standardized usability scales, and interviews for the "why did you stop using it" that surveys can't reach. That layer is empty today and I don't pretend otherwise — but the framework has the slots ready for when real users arrive.
