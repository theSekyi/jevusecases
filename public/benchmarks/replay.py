"""Offline replay, Python 3.10+. Keep command-failures.json beside this file.
Reads only the JSON. No commands are executed and no network access is needed.
"""
from collections import Counter
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import random
import re
import statistics

DATA = Path(__file__).with_name("command-failures.json")
DIGEST = "065152a166e7a32f24bab470be4fdb33e40482925a1f440f225fcde6d3b24b7b"
MODELS = ("jev-1.16.0", "jev-1.13.0")
BLOCKS = dict.fromkeys("py_run_module node_run cargo_run ruby_run perl_run php_run".split(), "programs")
BLOCKS.update(dict.fromkeys(("py_retry_job", "sh_wait_healthy"), "retries"))


def check(ok, message):
    if not ok:
        raise ValueError(message)


def pick(values, prefix, count):
    return sorted(values, key=lambda x: sha256(f"{prefix}-1:{x}".encode()).digest())[:count]


def fit(rows, predict, options):
    # Break ties on fewer missed failures, then distance from 0.5.
    def rank(cuts):
        misses = alarms = 0
        for scores, passed in rows:
            if predict(scores, *cuts) != passed:
                if passed:
                    alarms += 1
                else:
                    misses += 1
        return misses + alarms, misses, sum(abs(k - .5) for k in cuts)
    return min(options, key=rank)


def broad(p, threshold):
    return p["broad"] >= threshold


def narrow(p, completion, error, end):
    return (p["completed_work"] >= completion and p["unrecovered_error"] < error
            and p["abrupt_end"] < end)


def replay(data):
    cases, answers = data["cases"], data["answers"]
    check(len({c["id"] for c in cases}) == len(cases) == 600, "Case IDs")
    check(all(c["failed"] == (c["code"] != 0) for c in cases), "Exit codes")
    families = {c["family"]: c["kind"] for c in cases}
    check(Counter(c["family"] for c in cases) == dict.fromkeys(families, 10), "Family sizes")
    tune = set()
    for kind, size in [("tool", 17), ("script", 3)]:
        eligible = [f for f in families if families[f] == kind and f not in BLOCKS]
        tune.update(pick(eligible, "split", size))
    train = [c for c in cases if c["family"] in tune]
    test = [c for c in cases if c["family"] not in tune]
    repeated = [i for fail in (False, True)
                for i in pick([c["id"] for c in cases if c["failed"] == fail], "repeat", 50)]
    scores = {(a["model"], a["id"], a["round"]): a["p"] for a in answers}
    expected = {(m, c["id"], r) for m in MODELS for c in cases
                for r in (range(3) if c["id"] in repeated else range(1))}
    check(len(answers) == 1600 and set(scores) == expected, "Missing or duplicate answer")
    check(all(a["asked"] == a["model"] for a in answers), "Wrong model")
    check(all(p.keys() == data["questions"].keys() and all(0 <= v <= 1 for v in p.values())
              for p in scores.values()), "Incomplete or invalid scores")

    results = {"cases": len(cases), "scored": len(test), "scored failures": sum(c["failed"] for c in test),
               "tuning families": sorted(tune), "cutoffs": {}, "methods": {}, "comparisons": {},
               "repeats": {}, "speed and size": {}, "tries without an answer": 0}
    old, full = [re.compile(data["keywordPatterns"][k], re.I) for k in ("original", "expanded")]
    output = [c["text"].split("\n", 1)[1] for c in test]
    tails = ["\n".join([line for line in text.split("\n") if line.strip()][-10:]) for text in output]
    verdicts = {
        "always 'it worked'": [True] * len(test),
        "old keyword list": [not old.search(t) for t in output],
        "old list, last 10 lines": [not old.search(t) for t in tails],
        "fuller keyword list": [not full.search(t) for t in output],
        "fuller list, command included": [not full.search(c["text"]) for c in test],
    }
    for model in MODELS:
        rows = [(scores[model, c["id"], 0], c["code"] == 0) for c in train]
        cut = fit(rows, broad, [(k / 100,) for k in range(101)])
        cuts = fit(rows, narrow, product([k / 10 for k in range(11)], repeat=3))
        results["cutoffs"][model] = {"broad": list(cut), "narrow": list(cuts)}
        for rule, thresholds in [(broad, cut), (narrow, cuts)]:
            for suffix, values in [("", thresholds), (" at 0.5", (.5,) * len(thresholds))]:
                verdicts[f"{model} {rule.__name__}{suffix}"] = [
                    rule(scores[model, c["id"], 0], *values) for c in test]
        triplets = [[scores[model, i, r]["broad"] for r in range(3)] for i in repeated]
        results["repeats"][model] = {
            "cases asked three times": len(triplets),
            "identical score": sum(min(t) == max(t) for t in triplets),
            "largest change": round(max(max(t) - min(t) for t in triplets), 3),
            "verdict changed": sum(min(t) < cut[0] <= max(t) for t in triplets),
        }
        runs = [a for a in answers if a["model"] == model]
        latency = sorted(a["ms"] for a in runs)
        results["speed and size"][model] = {
            "answers": len(runs), "input tokens": sum(a["tokens"] for a in runs),
            "median ms": statistics.median(latency), "95th percentile ms": latency[int(.95 * len(runs))],
            "model reported": [model],
        }

    # Use the same 4,000 draws for each method and paired difference.
    groups = [BLOCKS.get(c["family"], c["family"]) for c in test]
    labels = sorted(set(groups))
    rng = random.Random(7)
    draws = [Counter(rng.choice(labels) for _ in labels) for _ in range(4000)]
    sizes = Counter(groups)
    denominators = [sum(n * sizes[k] for k, n in d.items()) for d in draws]

    def interval(values):
        totals = Counter()
        for k, value in zip(groups, values):
            totals[k] += value
        ratios = sorted(sum(n * totals[k] for k, n in d.items()) / size
                        for d, size in zip(draws, denominators))
        return [ratios[100], ratios[3899]]

    strata = [("failed" if c["failed"] else "passed") +
              (", has an error word" if old.search(t) else ", no error word")
              for c, t in zip(test, output)]
    right = {}
    for name, guesses in verdicts.items():
        hits = [guess == (c["code"] == 0) for guess, c in zip(guesses, test)]
        right[name] = hits

        def subset(mask):
            selected = [hit for hit, keep in zip(hits, mask) if keep]
            return [sum(selected), len(selected)]

        results["methods"][name] = {
            "right": sum(hits), "accuracy": sum(hits) / len(test), "range": interval(hits),
            "failures it called fine": sum(g and c["failed"] for g, c in zip(guesses, test)),
            "successes it called failed": sum(not g and not c["failed"] for g, c in zip(guesses, test)),
            "no answer": 0, "groups": {s: subset(v == s for v in strata) for s in sorted(set(strata))},
            "real tools": subset(c["kind"] == "tool" for c in test),
            "our scripts": subset(c["kind"] == "script" for c in test),
            "no output at all": subset(t == "(no output)" for t in output),
        }
    a, b = [m + " broad" for m in MODELS]
    for first, second in [(a, "fuller keyword list"), (a, "old keyword list"),
                          (b, "fuller keyword list"), (a, b), (MODELS[0] + " narrow", a)]:
        delta = [x - y for x, y in zip(right[first], right[second])]
        results["comparisons"][first + " vs " + second] = {
            "gap": sum(delta) / len(test), "range": interval(delta),
            "only first right": delta.count(1), "only second right": delta.count(-1),
        }
    return results


if __name__ == "__main__":
    raw = DATA.read_bytes()
    check(sha256(raw).hexdigest() == DIGEST, "Data file differs from revision 1")
    dataset = json.loads(raw)
    computed = replay(dataset)
    check(computed == dataset["results"], "Replay differs from the recorded results")
    print(json.dumps(computed, indent=2))
