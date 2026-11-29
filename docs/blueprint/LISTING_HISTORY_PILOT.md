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

## Historical symbol identity audit

```sh
python -m research.listing_history --db data/research.sqlite3 \
  --as-of 2026-11-28T12:00:00Z --audit-symbol --ticker AAA --exchange NASDAQ
```

This read-only diagnostic retains separate source-labelled venue/ticker slots,
observed issuer CIKs, source hashes, and each eligible snapshot's presence or
non-observation. Flags highlight changes in names, conflicting observed CIKs,
missing CIKs, reappearance after snapshot gaps, and non-observation in the latest
snapshot. A flag is a review cue, not proof of ticker reuse, cessation, identity
equivalence or legal validity. Even two slots with the same CIK are not assumed
to be the same instrument or a verified cross-listing. No later snapshots enter
the cutoff result.

The CLI opens an existing database in SQLite read-only mode rather than calling
the schema-initializing connection helper. Missing databases fail without being
created. No provider is activated, no registry ID is added, and no legacy
security or price record is changed. This is a diagnostic extension of the
existing identity pilot; international source ingestion and authoritative
instrument mapping remain gated.
