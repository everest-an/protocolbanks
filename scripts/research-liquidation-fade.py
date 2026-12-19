"""Quick simulated liquidation-cascade fade probe using cached Gate data."""
import json, math, pathlib
import numpy as np

DATA = str(pathlib.Path(__file__).resolve().parent.parent / ".data" / "positioning-research" / "gate-positioning-178d.json")
COINS = ["BTC", "ETH", "SOL"]
COST = 0.00045 + 0.0005


def rolling_z(arr, w):
    arr = np.asarray(arr, dtype=float)
    n = len(arr)
    out = np.full(n, np.nan)
    for i in range(w - 1, n):
        x = arr[i - w + 1 : i + 1]
        sd = np.std(x)
        if sd > 1e-12:
            out[i] = (arr[i] - np.mean(x)) / sd
    return out


def main():
    raw = json.load(open(DATA, encoding="utf-8"))
    per_coin = []
    for coin in COINS:
        bars = raw["coins"][coin]["candles"]
        stats = raw["coins"][coin]["stats"]
        smap = {int(round(s["time"] * 1000 / 3_600_000)): s for s in stats}
        rows = []
        for b in bars:
            s = smap.get(int(round(b["t"] / 3_600_000)))
            if not s:
                continue
            rows.append(
                (
                    b["t"],
                    b["o"],
                    b["h"],
                    b["l"],
                    float(b["c"]),
                    float(s["last_funding_rate"]),
                    float(s["open_interest_usd"]),
                    float(s["long_liq_usd"]),
                    float(s["short_liq_usd"]),
                )
            )
        per_coin.append(rows)
    keys = [set(r[0] for r in rows) for rows in per_coin]
    common = sorted(set.intersection(*keys))
    aligned = [[next(r for r in rows if r[0] == t) for t in common] for rows in per_coin]
    n = len(common)
    for W in (168, 336):
        for thresh in (1.0, 1.5, 2.0):
            rets = []
            turns_total = 0
            pos_all = []
            for rows in aligned:
                close = np.array([r[4] for r in rows])
                fund = np.array([r[5] for r in rows]) / 8.0
                oi = np.array([r[6] for r in rows])
                lng = np.array([r[7] for r in rows])
                sht = np.array([r[8] for r in rows])
                liq_net = (lng - sht) / np.maximum(oi, 1.0)
                z = rolling_z(liq_net, W)
                pos = np.zeros(n)
                cur = 0
                last = None
                for i in range(n):
                    if last is None or i - last >= 24:
                        last = i
                        s = z[i]
                        if np.isnan(s):
                            cur = 0
                        else:
                            cur = 1 if s >= thresh else (-1 if s <= -thresh else 0)
                    pos[i] = cur
                r = np.zeros(n - 1)
                for i in range(n - 1):
                    turn = 0 if i == 0 else abs(pos[i] - pos[i - 1])
                    r[i] = pos[i] * (close[i + 1] / close[i] - 1) - turn * COST - pos[i] * fund[i]
                rets.append(r)
                turns_total += int(np.abs(np.diff(pos)).sum())
                pos_all.append(pos[336:].mean())
            port = np.mean(rets, axis=0)[336:]
            eq = np.prod(1 + port)
            curve = np.cumprod(1 + port)
            peak = np.maximum.accumulate(curve)
            dd = np.max((peak - curve) / peak) * 100
            sh = port.mean() / port.std() * math.sqrt(24 * 365) if port.std() > 0 else 0
            r60 = port[-60 * 24 :]
            eq60 = np.prod(1 + r60) - 1
            print(
                f"W={W} th={thresh:3.1f} ret={((eq-1)*100):8.2f}% dd={dd:6.2f}% sh={sh:6.2f} turns={turns_total:4d} avgPos={np.mean(pos_all):+.2f} recent60d={eq60*100:7.2f}%"
            )


if __name__ == "__main__":
    main()
