# World ledger

An atlas of the economic life of the world. Point at a country and threads run to its biggest trade partners. Open it for
the goods it trades, what things cost there, how its GDP is spent and who saves or borrows. Or follow one of 1,217 goods
from seller to buyer, or one price from market to market.

## Run it

```bash
python3 serve.py
```

It opens http://localhost:8765. There is nothing to install and no key to get: the data is already in `app/data`.
(`python serve.py` on Windows.)

## Refresh the data

```bash
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
```

```bash
.venv/bin/python pipeline/refresh.py --fresh
```

The first run downloads about 3.5 GB into `.cache/` (gitignored). Without `--fresh` it reuses what is there.
Needs `curl` and `unzip`.

| Script | Reads | Writes |
|---|---|---|
| `fetch.py` | every source | `.cache/` |
| `services.py` | WTO–OECD BaTIS, 3 GB of CSV | `.cache/trade/services.parquet` |
| `trade.py` | BACI, 8.8 GB of CSV, streamed from the zip | `.cache/trade/*.parquet` |
| `build_trade.py` | those, plus UN Comtrade declarations and WTO–OECD services | `trade.json`, `c/*.json` by country, `p/*.json` by good |
| `build_macro.py` | World Bank, IMF, ICP | `macro.json` |
| `build_prices.py` | WFP, BLS, StatCan, EU, Eurostat, Economist, Pink Sheet | `prices.json`, `markets.json`, `commodities.json` |
| `check.py` | the finished JSON | fails if an identity breaks or a known figure drifts |

The app is plain ES modules with d3, no build step: `main.js` holds the state, `map.js` draws, `panel.js` writes the panel.

## Choices worth knowing

- **Reconciled trade.** BACI settles the difference between what seller and buyer declare. The pair view also shows both
  raw declarations, because the gap is often the story (Hong Kong and China, 2024: $378bn against $18.5bn).
- **A thread is a fixed sum of money** within any one view; the key says how much.
- **Street exchange rates.** Where WFP records a street rate over 10% weaker than the official one, prices use it.
  Otherwise sugar in Sudan would "cost" $16 a kilogram.
- **Outliers.** A market six times off its country's middle is dropped where there are five or more markets. A country eight
  times dearer than the world's middle, or fifty times cheaper, is dropped and printed by `build_prices.py`.
- **Numbeo is not used.** Check its terms before adding it. Shelf prices are therefore thin for Europe and East Asia, where
  the ICP category price levels fill in.

## Where Kalecki–Levy goes

The Economy tab has the outer shell for about 195 countries: government + private + rest of the world = 0. The profit equation needs
the private balance split into profits, dividends and household saving. For the OECD that is in the annual sector accounts;
for the US it is NIPA table 5.1.

## Licences

BACI: Etalab 2.0. WFP: CC BY-IGO. World Bank: CC BY 4.0. Natural Earth shapes: public domain. d3 and topojson: ISC.
The other sources are public; check their terms before any commercial use.
