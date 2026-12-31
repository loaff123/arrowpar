# ArrowPar

[Open ArrowPar · 在线体验](https://loaff123.github.io/arrowpar/)

With eleven tables and nine rounds, switching in round 8 gives the lowest planned imbalance. If the room misses that call, imbalance rises from 2.647 to 4.531. Calling rounds 7 and 8 keeps it at or below 2.855 across every single omission in the model.

ArrowPar helps a duplicate bridge director compare those choices in a Mitchell pairs session. It enumerates every legal schedule, shows which partnerships are affected by a missed call and exports the table assignments. No player names or scores are needed.

## Try a session

Run `node cli.mjs` in this directory for the complete eleven-table report. Use Node 24. There are no runtime packages. For the interactive version run `python3 -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000/ in a modern browser. The module worker needs HTTP. Calculation and replay stay in the browser.

1. Select **Planned**, then miss round 8 at all tables. Select **Robust** and miss round 7 at table 2 instead. Open **Show table assignments** and inspect the scoring directions.
2. Select a matrix cell with the mouse or arrow keys, or pick two partnerships from the lists. The breakdown shows their comparison on every set. Lower RMS means a more even distribution across partnerships.
3. Cycle a round between free, required and normal. Apply with **Find plans**. Compare exact call counts, including the switch rounds. **Planned CSV** exports the selected schedule before any incident. **Download analysis JSON** saves all strategies and their omission scores for the last applied setup.

| Eleven tables, nine rounds, up to three calls | Rounds | Planned RMS | Worst RMS |
|---|---|---:|---:|
| Robust | 7, 8 | 2.855 | 2.855 |
| Planned | 8 | 2.647 | 4.531 |
| Latest eighth | 9 | 3.079 | 4.531 |
| No calls, reference | — | 4.531 | 4.531 |

Four plans tie under each optimization objective here. The display picks the lexicographically latest. A robust choice can require more announcements and give worse planned balance. Check the indicators for fixed directions before using any schedule.

## Reproduce a published movement

Use nine full tables from [Moore, Table 1](REPORT.md#sources). Inspect `plain.nominalRms` and `rule.nominalRms` in report.json. They start with 4.492207 and 1.164646. The comparison with printed values is in [evidence/core.json](evidence/core.json).

```sh
echo '{"tables":9,"rounds":9,"budget":1,"on":[],"off":[]}' > session.json
node cli.mjs session.json > report.json
node cli.mjs --verify report.json
node cli.mjs --csv session.json > robust.csv
echo '{"input":{"tables":9,"rounds":9,"budget":1,"on":[],"off":[]},"switches":[9],"miss":{"round":9,"table":2}}' | node cli.mjs --audit
```

Verification recomputes the report and prints `Verified` on success. CSV always uses the robust plan in the CLI. Audit reconstructs a specified schedule independently of pins and budget, up to four calls. Use `null` for no miss or table 0 for the whole room. Use plain integers and unique keys in UTF-8 JSON up to 2 MiB.

## Director's checklist

- Use 3–25 full tables, equal-sized board sets and 3 or more rounds. Stop by round T for odd T or T−1 for even T. Choose a budget from zero through the smaller of four and the round count. Lists `on` and `off` are disjoint required and forbidden rounds, numbered from 1.
- Table j starts with stationary pair j, moving pair T+j and set j. Moving pairs advance one table, sets move down one, wrapping at the ends. At even T, moving pairs advance **two** tables after round T/2. A call swaps scoring directions for that round only. Restore normal direction for the next unmarked round.
- The two groups stay separate with zero or all rounds switched. Treat these cases as two-winner references. The plain reference ignores pins. Confirm local rules before combining rankings.
- This models comparison exposure under matchpoint scoring. It cannot predict winners, infer the likelihood of an error or certify competitive fairness. It excludes phantom pairs, relays, unequal sets, multiple errors, Howell and other movements.

## Rebuild and tests

```sh
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
CHROMIUM=/usr/bin/chromium BENCH=1 BROWSER=1 sh tests/run.sh
```

Core checks need only Node 24 and Python 3.12. The last two commands add the benchmark and Chromium checks with locked development packages. Results go to dist/. See [the technical report](REPORT.md) for methods, counterexamples and test conditions. [MIT license](LICENSE).

## 中文

11 桌、9 轮，若只考虑正常执行，第 8 轮换向可把失衡度降至 2.647。若全场漏换这一轮，失衡度会升到 4.531。第 7、8 轮均换向时，模型内正常执行或漏换一次的失衡度都不超过 2.855。两种目标各有四个并列最优方案。

ArrowPar 帮助复式桥牌双人赛裁判安排米切尔移位。它枚举满足限制的全部方案，按牌组解释每两对选手之间的比较值，并导出逐桌移位表。失衡度越低代表比较值分布越均匀。稳健方案可能增加通知次数，也可能牺牲正常执行时的均衡度。

- 在项目目录运行 `node cli.mjs` 即可离线复现默认场次。网页可用 `python3 -m http.server 8000 --bind 127.0.0.1` 启动，打开 http://127.0.0.1:8000/ 后选择简体中文。网页在浏览器内计算，无需提交姓名或成绩。
- 选择“正常优先”，模拟全场漏换第 8 轮。再选“稳健优先”，只让第 2 桌漏换第 7 轮。查看移位表，用方向键或下拉框选择两对选手，逐组核对。点击轮次可指定必须换向或保持原向，再点“计算方案”。
- CSV 导出所选计划，JSON 保存上次计算的全部策略及漏换指标。模拟事故不修改原计划。用 `node cli.mjs --verify report.json` 复算，成功输出 `Verified`。上方九桌命令可复现文献案例。运行 `sh tests/run.sh` 检查核心功能。
- 适用 3–25 整桌、等量牌组、至少 3 轮。奇数桌最多打满桌数，偶数桌少一轮。至多换向 4 轮。第 j 桌从固定对 j、流动对 T+j 和牌组 j 开始。流动对升一桌，牌组降一桌，首尾循环。偶数桌在第 T/2 轮结束后流动对升两桌。换向只改变当轮计分方向。
- 全程原向或全程换向仅供双冠军赛参照。合并排名须核对俱乐部规则。模型衡量比赛分比较关系，不预测名次或事故概率。缺桌、接力、牌量不等、多次失误及其他移位制不在范围内。[方法与实测](REPORT.md) · [MIT 许可](LICENSE)
