"""Independent Mitchell simulator. Run python3 -B tests/reference.py from the project root."""

from collections import Counter, defaultdict
from copy import deepcopy
from itertools import combinations
import json
from math import isclose, sqrt
from random import Random
from subprocess import run

SEED = 817153


def movement(tables, rounds, switches, missed=None):
    """Rotate lists instead of solving for a table's occupants by modular arithmetic."""
    moving = list(range(tables, 2 * tables))
    boards = list(range(tables))
    records = [[] for _ in boards]
    played = [set() for _ in range(2 * tables)]
    opponents = set()
    schedule = []
    for r in range(1, rounds + 1):
        row = []
        for i, (j, b) in enumerate(zip(moving, boards, strict=True)):
            flip = r in switches and missed not in ((r, 0), (r, i+1))
            x, y = (j, i) if flip else (i, j)
            assert (i, j) not in opponents
            opponents.add((i, j))
            for pair in (x, y):
                assert b not in played[pair]
                played[pair].add(b)
            records[b].append((x, y))
            row.append(dict(round=r, table=i+1, set=b+1, ns=x+1, ew=y+1, switched=flip))
        schedule.append(row)
        moving.insert(0, moving.pop())
        if 2 * r == tables:
            moving.insert(0, moving.pop())
        boards.append(boards.pop(0))

    # Compare two results. If NS at the first table wins a matchpoint,
    # EW at the other wins too. These two are teammates for this comparison.
    # Each direct opponent accumulates one point for every other table.
    m = [[0] * (2*tables) for _ in played]
    for traveller in records:
        assert len(traveller) == rounds
        for (a, b), (c, d) in combinations(traveller, 2):
            m[a][d] -= 1
            m[d][a] -= 1
            m[b][c] -= 1
            m[c][b] -= 1
            for x in (a, d):
                for y in (b, c):
                    m[x][y] += 1
                    m[y][x] += 1
    assert all(sum(row) == rounds*(rounds-1) and row[i] == 0 for i, row in enumerate(m))
    values = [m[i][j] for i, j in combinations(range(2*tables), 2)]
    mean = sum(values)/len(values)
    rms = sqrt(sum((x-mean)**2 for x in values)/len(values))
    return dict(matrix=m, mean=mean, rms=rms, score=sum(x*x for x in values), rounds=schedule)


def compare(actual, expected, field="result"):
    """Check each required field. Extra presentation metadata is allowed."""
    if isinstance(expected, dict):
        assert isinstance(actual, dict), field
        for key, value in expected.items():
            assert key in actual, (field, key)
            compare(actual[key], value, f"{field}.{key}")
    elif isinstance(expected, list):
        assert isinstance(actual, list) and len(actual) == len(expected), field
        for i, value in enumerate(expected):
            compare(actual[i], value, f"{field}[{i}]")
    elif isinstance(expected, float):
        assert isclose(actual, expected, rel_tol=0, abs_tol=1e-10), (field, actual, expected)
    else:
        assert actual == expected and type(actual) is type(expected), (field, actual, expected)


def outcome(t, r, switches, counts):
    normal = movement(t, r, switches)
    worst = normal
    misses = []
    for k in switches:
        room, *individual = [movement(t, r, switches, (k, i)) for i in range(t+1)]
        counts["roomOmissions"] += 1
        counts["tableOmissions"] += t
        # All positions should be equivalent in the absence of a phantom pair.
        assert len({x["score"] for x in individual}) == 1
        one = individual[0]
        misses.append(dict(round=k, room=room["score"], roomRms=room["rms"],
                           table=one["score"], tableRms=one["rms"]))
        worst = max([worst, room, *individual], key=lambda x: x["score"])
    return dict(switches=list(switches), score=normal["score"], nominalRms=normal["rms"],
                misses=misses, worst=worst["score"], worstRms=worst["rms"])


def choices(plans):
    def pick(primary, secondary):
        def key(p):
            return p[primary], p[secondary], len(p["switches"])

        best = min(map(key, plans))
        tied = [p for p in plans if key(p) == best]
        return dict(max(tied, key=lambda p: p["switches"]), ties=len(tied))

    return dict(count=len(plans), nominal=pick("score", "worst"), robust=pick("worst", "score"))


def exhaustive(item, counts):
    t, r = item["tables"], item["rounds"]
    on, off = set(item["on"]), set(item["off"])
    groups = defaultdict(list)
    for k in range(item["budget"]+1):
        for switches in combinations(range(1, r+1), k):
            if on.issubset(switches) and off.isdisjoint(switches):
                counts["legalPlans"] += 1
                groups[k].append(outcome(t, r, switches, counts))
    plans = [p for group in groups.values() for p in group]
    result = choices(plans)
    if result["nominal"]["switches"] != result["robust"]["switches"]:
        counts["differentOptima"] += 1
    if result["nominal"]["ties"] > 1:
        counts["tiedNominal"] += 1
    rule_k = min(max(groups), max(min(groups), (r+4)//8))
    return dict(result, frontier=[dict(k=k, **choices(g)) for k, g in groups.items()],
                plain=outcome(t, r, (), counts), rule=groups[rule_k][-1])


def trials():
    rand = Random(SEED)

    def trial(t, r, budget, on, off):
        allowed = sorted(set(range(1, r+1))-set(off)-set(on))
        switches = sorted(on + rand.sample(allowed, rand.randint(0, min(len(allowed), budget-len(on)))))
        miss = None
        if switches and rand.randrange(3):
            miss = dict(round=rand.choice(switches), table=rand.choice([0, rand.randint(1, t)]))
        return dict(input=dict(tables=t, rounds=r, budget=budget, on=on, off=off),
                    switches=switches, miss=miss)

    for t in range(3, 9):
        for r in range(3, t+t%2):
            yield trial(t, r, min(4, r), [], [])
    for _ in range(116):
        t = rand.randint(3, 9)
        r = rand.randrange(3, t+t%2)
        budget = rand.randint(0, min(4, r))
        pool = list(range(1, r+1))
        rand.shuffle(pool)
        pinned = rand.randint(0, budget)
        end = rand.randint(pinned, r)
        yield trial(t, r, budget, sorted(pool[:pinned]), sorted(pool[pinned:end]))
    for t in range(9, 26):
        r = t - 1 + t%2
        # These full-size runs still inspect all tables. Only one round is eligible.
        yield trial(t, r, 1, [], list(range(1, r)))

    # A shared scratch buffer once corrupted the second table omission
    # after scoring the first pinned call's whole-room cancellation.
    for t in (3, 9):
        yield dict(input=dict(tables=t, rounds=t, budget=2, on=[1, 2], off=[]),
                   switches=[1, 2], miss=dict(round=2, table=1))
    # Recheck the default, full Mitchell and skip examples without pruning.
    yield trial(11, 9, 3, [], [])
    yield trial(9, 9, 3, [], [])
    yield trial(12, 11, 3, [], [1, 6, 7])


def reference(trial, counts):
    config, miss = trial["input"], trial["miss"]
    detail = movement(config["tables"], config["rounds"], trial["switches"],
                      (miss["round"], miss["table"]) if miss else None)
    result = exhaustive(config, counts)
    if config["on"] == [1, 2] and config["rounds"] == config["tables"] and miss == dict(round=2, table=1):
        assert result["nominal"]["misses"][1]["table"] == detail["score"]
    return dict(result=result, detail=detail)


def negative(example, expected):
    mutations = [
        lambda x: x["detail"]["matrix"][0].__setitem__(1, 999),
        lambda x: x["detail"]["rounds"][0][0].update(ew=0),
        lambda x: x["result"]["nominal"].update(ties=0),
        lambda x: x["result"]["robust"].update(worst=-1),
        lambda x: x["result"]["frontier"][1]["nominal"]["misses"][0].update(table=0),
        lambda x: x["result"]["frontier"][1]["nominal"]["misses"][0].update(room=0),
    ]
    for modify in mutations:
        broken = deepcopy(example)
        modify(broken)
        try:
            compare(broken, expected)
        except AssertionError:
            continue
        raise AssertionError("Mutated result passed")
    return len(mutations)


def main():
    if not __debug__:
        raise RuntimeError("Tests require assertions to be enabled")
    data = list(trials())
    counts = Counter()
    # Keep each request and its output small enough to pipe on all platforms.
    for start in range(0, len(data), 20):
        batch = data[start:start+20]
        raw = run(["node", "cli.mjs", "--batch"], input=json.dumps(batch),
                  text=True, stdout=-1, timeout=40, check=True)
        results = json.loads(raw.stdout)
        for i, (trial, result) in enumerate(zip(batch, results, strict=True)):
            expected = reference(trial, counts)
            try:
                compare(result, expected)
            except AssertionError:
                print("Mismatch at", start+i, json.dumps(trial))
                raise
            if not start and not i:
                counts["corruptionsRejected"] = negative(result, expected)
            if trial["input"] == dict(tables=3, rounds=3, budget=2, on=[1, 2], off=[]):
                assert result["result"]["nominal"]["misses"][1]["table"] == 102
                prior = deepcopy(result)
                prior["result"]["nominal"]["misses"][1]["table"] = 134
                try:
                    compare(prior, expected)
                except AssertionError:
                    counts["corruptionsRejected"] += 1
                else:
                    raise AssertionError("Former pinned-round bug went undetected")
            counts["scenarios"] += 1
            counts["evenTables"] += int(trial["input"]["tables"] % 2 == 0)
            counts["curtailed"] += int(trial["input"]["rounds"] < trial["input"]["tables"] - 1 + trial["input"]["tables"] % 2)
    print(json.dumps(dict(seed=SEED, **counts)))


if __name__ == "__main__":
    main()
