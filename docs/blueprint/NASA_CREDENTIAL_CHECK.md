# NASA credential access checks
Owner-reported Earthdata token expiration: 2027-01-25 20:36 EST (2027-01-26 01:36 UTC); recommended rotation by January 18, 2027. Do not put token values or account passwords in Git. Replace the FIRMS key exposed in a chat before testing it; never copy it into docs. Credentials are not verified by registration alone.

The dedicated NASA credential check workflow uses only the named repository secrets. It makes a bounded CMR GraphQL metadata query with an Earthdata bearer header and a one-day DONKI query with DATA_GOV_API_KEY. Success establishes a sample response, not blanket download entitlement. FIRMS status check is manual-only after owner confirms rotation; the workflow prints numeric transaction limit/use only. No retries, redirects, deployment, artifacts, raw response bodies, or secret values. A failure is not proof of an invalid key; network, schema, and entitlement errors are distinct possible causes. The push check is restricted to the dedicated review branch; manual run on main after review.

## Mission transition
NASA announced November 17, 2026 that Terra science data collection is ending; the FIRMS notice supplied by the owner specifies December 1, 2026. https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/
Retain Terra historical observations and platform tags. New fire feeds prioritize verified available NOAA-20 and NOAA-21 VIIRS products; discover availability using official FIRMS product lists, avoid treating archived S-NPP/Terra as live, and retain Aqua only where currently available. Historical vegetation/snow products need a collection-specific transition plan and independent calibration; do not merge different spatial resolutions or sensors blindly. FIRMS WMS, WFS, area/country, availability and archive functions require separate endpoint tests. Use server-side requests only; shared MAP_KEY limit documented as 5,000 transactions per ten minutes. https://firms.modaps.eosdis.nasa.gov/api/map_key

## NASA gateway catalog access
Reuse DATA_GOV_API_KEY for documented gateway endpoints (DONKI, NeoWs, TechTransfer, optional EPIC gateway). Default gateway quota 1,000 requests/hour shared, subject to endpoint limits. APOD legacy API retires December 1, 2026; use new public NASA Science APOD API if approved. EONET, GIBS, public image/video library, Exoplanet TAP, public OSDR, SSCWeb, SSD/CNEOS and Trek have direct service interfaces; do not send a NASA key to unrelated hosts. TechPort direct docs require its session token; verify access separately. TLE is an external catalog listing, not a guaranteed NASA gateway endpoint; defer unless an approved aggregate civilian use case and rights are established. InSight Mars weather is historical (mission ended 2022), not live. Astronomy/media functions are deferred pending owner relevance approval. Public OSDR space biology and public patent/software/spinoff metadata are candidates for research intelligence; exclude controlled human datasets and verify rights. No feature IDs added without approval.

Official documentation:
- https://api.nasa.gov/
- https://api.nasa.gov/assets/html/authentication.html
- https://graphql.earthdata.nasa.gov/docs/optional-headers/authentication/
- https://techport.nasa.gov/help/api
- https://firms.modaps.eosdis.nasa.gov/mapserver/wms-info/
- https://firms.modaps.eosdis.nasa.gov/mapserver/wfs-info/
- https://ssd-api.jpl.nasa.gov/doc/
- https://www.nasa.gov/osdr-api/

## Verified credential smoke check — November 26, 2026 EST
GitHub Actions [run 45925022494](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45925022494) passed on main at `1c2c7a94dc8399a6889f326b1c542b57c73f4297`. Earthdata CMR GraphQL metadata sample passed (bearer header supplied; public metadata may not require authentication, so no proof of protected collection download); NASA DONKI CME sample passed (rate headers 2500/hour, 2499 remaining); replacement FIRMS status passed (5000 transactions/10 minutes, 0 current transactions). Owner confirmed key replacement and supplied Earthdata expiration January 25, 2027 20:36 EST (January 26 01:36 UTC); recommend rotation January 18. No secret values or response payloads stored. See [structured evidence](NASA_VERIFIED_ACCESS.csv). All broader endpoints, dataset downloads, licensing and feature implementation remain unverified. Quotas are dated observations, not guarantees.
