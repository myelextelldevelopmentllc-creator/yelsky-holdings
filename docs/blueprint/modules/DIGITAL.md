# Digital assets

See [Master Blueprint](../MASTER_BLUEPRINT.md). Global scope and source rights apply.

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-DIGITAL-001 | Cryptocurrency market dashboard | New — planned / unverified |
| YEL-DIGITAL-002 | Stablecoin supply monitor | New — planned / unverified |
| YEL-DIGITAL-003 | DeFi liquidity dashboard | New — planned / unverified |
| YEL-DIGITAL-004 | Protocol revenue analytics | New — planned / unverified |
| YEL-DIGITAL-005 | Digital asset market concentration | New — planned / unverified |


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
CoinMarketCap Basic key-info passed, CoinGecko Demo ping unresolved, DefiLlama free keyless personal/noncommercial only. Existing five DIGITAL requirements retain scope; market data, exchange/pool identity and protocol metrics only with exact endpoint, terms and quota. New capability ideas in audit backlog, no production activation.


## Final Batch 6/7 owner-approved reconciliation
- YEL-DIGITAL-001 (B6-001): Crypto asset identity, chain and contract mapping; quote reconciliation — Match asset IDs/network/contract and quote time/currency; distinguish wrapped assets and symbol collisions; show disagreement, no automatic merge. Sources: CoinMarketCap; CoinGecko.
- YEL-DIGITAL-006 (B6-002): Digital asset exchange market quality and venue concentration — Compare documented spot venue volume, coverage, reported vs adjusted methodologies and concentration; no claim of execution quality without evidence. Sources: CoinMarketCap; CoinGecko.
- YEL-DIGITAL-007 (B6-003): DEX pool and liquidity explorer — Link chain, pool and token identifiers; distinguish reserves from TVL and quote from trades; OHLC intervals, liquidity and stale prices; no swap/order operations. Sources: CoinGecko; CoinMarketCap.
- YEL-DIGITAL-003 (B6-004): Chain/protocol TVL and category concentration — Normalize chain, protocol, time, currency, inclusion and duplicate collateral; disclose double counting. Sources: DefiLlama.
- YEL-DIGITAL-002 (B6-005): Stablecoin supply and peg deviation — Separate chain balances and bridged supply; define peg currency, quote window and deviation; no redemption guarantee. Sources: DefiLlama; CoinMarketCap; CoinGecko.
- YEL-DIGITAL-004 (B6-006): Protocol fees and revenue consistency — Separate gross fees, protocol revenue and incentives; align periods and methodology. Sources: DefiLlama.
- YEL-DIGITAL-005 (B6-007): Digital asset dominance and concentration — Define circulating market-cap denominator, excluded assets and vintage; compare source disagreement. Sources: CoinMarketCap; CoinGecko; DefiLlama.
- YEL-DIGITAL-008 (B6-008): Token supply, diluted valuation and documented unlock risk — Distinguish circulating/total/max supply, FDV assumption and evidenced unlock schedules; no guessed dates. Sources: CoinMarketCap; CoinGecko.
- YEL-DIGITAL-002 (B6-009): Digital asset historical quality and depeg/liquidity stress — Validate gaps and stale observations; hypothetical depeg and liquidity shocks with sensitivity and no execution; extends existing risk and quality engines. Sources: CoinMarketCap; CoinGecko; DefiLlama.
