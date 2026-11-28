# Point-in-time listing history pilot

This pilot reads the existing immutable `listing_snapshots` and
`listing_observations` tables. It does not call a provider, create a competing
security master, or infer an instrument match from a ticker.

## Use

Select the latest retained exchange-directory snapshot observed by a cutoff:

```sh
python -m research.listing_history --db data/research.sqlite3 \
  --as-of 2026-11-28T12:00:00Z
```

Return all retained listing observations up to the cutoff, optionally filtered
to one ticker and exchange:

```sh
python -m research.listing_history --db data/research.sqlite3 \
  --as-of 2026-11-28T12:00:00Z --history --ticker AAPL --exchange NASDAQ
```

The cutoff must include a timezone. Results include the selected snapshot ID,
retrieval timestamp, source-file timestamps and hashes. A selected snapshot
means only that the source listed those rows when YELSKY captured it. A gap in
observations does not prove delisting; snapshot time is not a legal effective
date. Ticker reuse, share classes, ADRs, and cross-listings remain separate and
unresolved pending authoritative instrument identifiers and reviewable dated
evidence.

## Scope and next gate

The pilot makes existing US directory history queryable without changing
legacy issuer, listing, price or screen records. It does not establish a global
instrument master. The next extension requires a licensed or explicitly
permitted instrument-identifier source, source-specific historical coverage,
identifier effective dates, and review rules for conflicting or reused
identifiers. Until those gates are met, cross-market joins must remain
unresolved rather than being guessed from names or ticker strings.
