# Token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/AbuAfnaan18/Token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/AbuAfnaan18/Token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Launch Radar ranks pre-token DeFi protocols by implied token value and hands in a dashboard a reader can use: which protocol is worth farming next, and what to do about it.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## The model (radar-2)

```
implied = round( tvl × comp × 0.50 × growth × maturity × breadth )
comp     = median market-cap / TVL of live tokens in the category (min 3),
           else the global median — clamped [0.05, 2.00]
growth   = 1 + 0.45 × sign(7d%) × ln(1 + |7d%| / 20), floored at 0.15
maturity = 0.55 + 0.45 × sqrt(min(age, 1460d) / 1460d)
breadth  = 1 + 0.04 × min(chains, 5)
```

Node 22, standard library only. Reads the sealed snapshot from `/input/snapshot.json`
(or `--input`), writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and
`dossier.json` to `/output` (or `MAKEFUN_OUTPUT_DIR`). Deterministic: two runs write
byte-identical output.

The comparables and the median-age fallback (484 days) are read out of the snapshot
at run time. No protocol name is special-cased. The board holds 200 rows: the 40
watchlist protocols plus the 160 sub-$50M early finds the model rates highest.
Live-token protocols are set aside with their market caps. Every row carries an
8-step farm plan fitted to its category, with gas priced on its own first chain.
