# YEL-ATLAS-058 · Satellite mission notices

Open Macro → Economy → Satellite mission notices. Dates include the full UTC day through the report date. The panel requires no local extract or provider request.

The [NASA mission announcement](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/) was published November 17, 2026 and recorded here November 27. The latter date is the first eligible date. December 1 was the planned cutoff. The [NASA MODIS Characterization Support Team](https://mcst.gsfc.nasa.gov/news/terra-modis-end-science) reported on December 8 that Terra MODIS science collection ended December 1. The confirmation and its source link appear only from December 8. Safe mode was commanded around 15:50 UTC. The last product timestamp remains unknown.

Historical Terra observations remain separate. NOAA-20 and NOAA-21 VIIRS are candidates pending availability and cross-sensor calibration checks. There is no automatic substitution.

Run `node tests/test_sensor_notice.cjs`. The dashboard suite exercises five desktop widths on a dated loopback fixture. For a local copy of the December 19 archive use `python3 tests/browser_sensor_notice.py http://127.0.0.1:PORT/ --archive`.
