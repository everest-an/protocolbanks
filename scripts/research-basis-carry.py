"""Delta-neutral spot+perp basis carry probe on Gate BTC/ETH/SOL 1h data (171d)."""
import json, math, time, urllib.request, pathlib
import numpy as np

DATA = str(pathlib.Path(r"C:/Users/ASUS/AppData/Local/Temp/pb-research-data/gate-positioning-178d.json"))
COINS = [("BTC", "BTC_USDT"), ("ETH", "ETH_USDT"), ("SOL", "SOL_USDT")]
COST_PER_LEG_CHANGE = 0.0025  # spot 10bp + perp 5bp + 2*5bp slippage = 25bp per entry or exit


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "protocolbanks-basis-probe"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_spot(pair, start, end):
    by_t = {}
    cursor = start
    while cursor < end:
        to = min(cursor + 1000 * 3600 - 1, end)
        url = f"https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair={pair}&interval=1h&from={cursor}&to={to}"
        rows = fetch_json(url)
        for row in rows:
            t = int(row[0]) * 1000
            by_t[t] = float(row[2])  # close
        cursor = to + 1
        time.sleep(0.1)
    return by_t


def main():
    raw = json.load(open(DATA, encoding="utf-8"))
    start = min(int(raw["coins"][c]["candles"][0]["t"]) for c, _ in COINS) // 1000
    end = min(int(raw["coins"][c]["candles"][-1]["t"]) for c, _ in COINS) // 1000
    series = {}
    for coin, pair in COINS:
        c = raw["coins"][coin]
        by_t = {}
        smap = {int(round(s["time"] * 1000 / 3600000)): s for s in c["stats"]}
        for b in c["candles"]:
            t = int(b["t"])
            s = smap.get(int(round(t / 3600000)))
            if not s:
                continue
            by_t[t] = {
                "perp": float(b["c"]),
                "funding8": float(s["last_funding_rate"]),
                "oi": float(s["open_interest_usd"]),
            }
        spot = fetch_spot(pair, start, end)
        rows = []
        for t in sorted(set(by_t) & set(spot)):
            row = by_t[t]
            rows.append((t, spot[t], row["perp"], row["funding8"] / 8.0, row["oi"]))
        series[coin] = rows
        print(coin, "aligned rows", len(rows), "first", rows[0][0], "last", rows[-1][0])
    # common timestamps
    common = sorted(set.intersection(*(set(r[0] for r in rows) for rows in series.values())))
    aligned = {c: [next(r for r in series[c] if r[0] == t) for t in common] for c, _ in COINS}
    n = len(common)
    print("common", n, "hours", round(n / 24, 1), "days")

    for entry_ann in (0.05, 0.10, 0.15):
        for exit_ann in (0.0, entry_ann * 0.5):
            port_parts = []
            trades_total = 0
            exposure_total = []
            fund_total = 0.0
            basis_total = 0.0
            for coin, _ in COINS:
                rows = aligned[coin]
                spot = np.array([r[1] for r in rows])
                perp = np.array([r[2] for r in rows])
                fund_h = np.array([r[3] for r in rows])
                # rolling 24h average annualized funding rate
                ann = np.full(n, np.nan)
                for i in range(23, n):
                    ann[i] = fund_h[i - 23 : i + 1].mean() * 24 * 365
                pos = np.zeros(n)
                cur = 0
                trades = 0
                for i in range(n):
                    a = ann[i]
                    if not np.isfinite(a):
                        pos[i] = 0
                        continue
                    if cur == 0 and a >= entry_ann:
                        cur = 1
                        trades += 2  # entry two legs
                    elif cur == 1 and a <= exit_ann:
                        cur = 0
                        trades += 2  # exit two legs
                    pos[i] = cur
                hourly = np.zeros(n - 1)
                for i in range(n - 1):
                    if pos[i] == 1:
                        spot_ret = spot[i + 1] / spot[i] - 1
                        perp_ret = perp[i + 1] / perp[i] - 1
                        basis_pnl = spot_ret - perp_ret
                        fund_pnl = fund_h[i]  # short perp receives positive funding; negative pays
                        hourly[i] = basis_pnl + fund_pnl
                        fund_total += fund_pnl
                        basis_total += basis_pnl
                    cost = 0.0
                    if i > 0 and pos[i] != pos[i - 1]:
                        cost = COST_PER_LEG_CHANGE
                    hourly[i] -= cost
                port_parts.append(hourly)
                exposure_total.append(pos.mean())
                trades_total += trades
            port = np.mean(port_parts, axis=0)
            # trim warmup 24h
            r = port[24:]
            eq = 100.0
            peak = 100.0
            worst = 0.0
            for x in r:
                eq *= 1 + x
                peak = max(peak, eq)
                worst = max(worst, (peak - eq) / peak * 100)
            sh = r.mean() / r.std() * math.sqrt(24 * 365) if r.std() > 0 else 0
            print(
                f"entry>={entry_ann*100:4.1f}% exit<={exit_ann*100:4.1f}% | ret={(eq-100):7.2f}% dd={worst:5.2f}% sh={sh:5.2f} trades={trades_total:3d} exposure={np.mean(exposure_total):.2f} fundPnLSum={fund_total*100:6.2f}% basisPnLSum={basis_total*100:6.2f}%"
            )


if __name__ == "__main__":
    main()
