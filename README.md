# Parking Ledger

[Compare Toronto parking tickets](https://coolcode.ca/parkingledger/) by year, offence, hour, month or listed fine. This browser tool uses a fixed local snapshot. Opening the page downloads aggregate figures only. There is no account, API key, GPS lookup or visitor upload.

<!-- coolcode:guide -->
Play the Ticket Clock quiz or try Rush hour. In 2025, unpaid parking machines led at 3 pm and rush-hour stops led at 4 pm. Pick an offence to trace its history. In Vancouver, choose 800 Richards Street and compare the same nine months of 2025 and 2026.
<!-- /coolcode:guide -->

## Ticket Clock

[Try the five-round quiz](https://coolcode.ca/parkingledger/?clock=2025&hour=12&vs=23&quiz=1) or [open the hourly comparison](https://coolcode.ca/parkingledger/?clock=2025&hour=12&vs=23). Tap or drag the 24-hour dial, use the slider with arrow keys, play one full day or set either hour directly. Choose any annual file from 2008 to 2025. Every tick pools that local hour across the whole year. No individual day or location is selected. Counts cannot establish the chance of a ticket.

The [2025 City ZIP](https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/8c233bc2-1879-44ff-a0e4-9b69a9032c54/resource/0c4aa89c-ec26-45f7-86a1-eee89e9e3fb1/download/parking-tickets-2025.zip) contains Parking_Tags_Data_2025.csv. Count TIME_OF_INFRACTION from 1200 through 1259 for 157,398 tickets and 2300 through 2359 for 17,209. These were the highest and lowest hours. Noon had 9.1 times as many tickets. Of 2,051,175 records, 2,050,753 contribute to the dial. The other 422 have missing or invalid times. Each bar’s length starts at the inner ring and scales linearly to that year's largest hourly count. Rank is one plus the number of hours with more tickets. The comparison divides the higher total by the lower, displaying a difference for ratios below 1.1 or a zero denominator.

[Try rush hour](https://coolcode.ca/parkingledger/?clock=2025&hour=15&vs=16). The top code and description pair at 3 pm was 207 for an unpaid parking machine (20,631). At 4 pm it was 403 for stopping during rush hour (27,457). The offence table and CSV include all pairs with at least one ticket in either hour, ordered by first count, then second count, then code and description. Swap hours to rerank. Select a row to see that pair’s hourly breakdown with an earlier year, or the following year for 2008.

Play quiz draws distinct pairs without ties from the chosen year. One point goes to each correct guess. Challenge a friend opens the selected pair first, followed by random pairs. The answer reveals the actual city totals, leading offences, the annual ZIP and hour filters. Link to hours shares the year and hours without the quiz. Guesses and score stay in memory.

## Reading a result

Try [Toronto code 207 in 2023 and 2025](https://coolcode.ca/parkingledger/?code=207&from=2023&to=2025). The city published 366,917 tickets for this wording in 2023 and 270,929 in 2025. In between, the 2024 file has 220,662 at $30 and 108,634 at $50. The [city announced 123 increases effective August 1, 2024](https://www.toronto.ca/news/city-of-toronto-parking-fines-to-increase-on-august-1-to-support-safer-roads-and-reduce-congestion/). Counts alone cannot show whether a fee change caused a decline.

- The comparison uses Toronto’s infraction code and short description together, after trimming outer whitespace and uppercasing. Treat renamed offences as separate series. The shortcut names are for readability. The exact city wording stays above the results. Missing years show a dash and empty CSV values. For a year with matching records, a zero in an individual month, hour or fine band means the published records contain none for that bin.
- Top offences rank citywide records in the later year. Percentage change uses the earlier year as the denominator. Annual charts start at zero. The table below the chart gives exact counts and sums. Monthly and hourly breakdowns are independent views of the two selected years. Local times have no timezone conversions.
- Set fines are the amounts listed in the files, in nominal CAD. The average includes recorded zeroes. Actual payments, court decisions and revenue are unavailable. Numbers reflect enforcement, reporting practices and traffic. There is no denominator for calculating the chance of a ticket. For a current violation see [Toronto’s instructions](https://www.toronto.ca/services-payments/tickets-fines-penalties/parking-violations/about-parking-violations/).
- The monthly CSV contains every covered year for the selected offence, with ticket count, total listed fines and match status. Comparison links encode the selected years, code and source description. The keyword search stays local. The shared CoolCode navigation and page counter load in production. No search text or ticket information is sent to external services. Meter Math and Bike Counts links open related tools with different coverage.

Select an amount under **Fine** to see its monthly counts for the two years. For example, [look up $50 tickets for code 207](https://coolcode.ca/parkingledger/?code=207&from=2023&to=2024&fine=50#details) and check August 2024. Use **All amounts** to reset. The filter only affects the monthly comparison. The separate table CSV and breakdown link preserve the displayed grouping and amount. The original all-years CSV still covers every amount.

## Source and reconciliation

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Source [City of Toronto, Parking Tickets](https://open.toronto.ca/dataset/parking-tickets/) and [official resource inventory](https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/package_show?id=parking-tickets). Annual ZIP versions, publisher modification dates, lengths, SHA-256 hashes and reviewed counts are in [sources.json](sources.json). The date checked is the archive review date. No current-year extrapolation or scheduled updates.

Checked 2026-12-17. The ledger reconciles 41,040,491 ticket records from 2008 through 2025. Toronto omits incomplete records from its exports. Every published data row counts once. A masked ticket number is unsuitable as a persistent unique ID. No linking across individual tickets is attempted. No tag, address, province or individual ticket data is included in the published aggregate.

Each annual ZIP is processed one member at a time in memory-bounded streams. Checks include the archive digest and size, member CRC, repeated member detection, field order, record width, all calendar days, numeric fines, exact annual and unknown-hour counts, and balanced hourly and monthly distributions. The 2025 export ends with a database count of 2,051,175 records. The importer verifies that trailer against the parsed row count. Empty lines are tracked separately.

The 2008 and 2010 files use UTF-16. The other files are read with Latin-1 for byte preservation, with ASCII descriptions verified. The reviewed files store one ticket per physical line. Six records have broken quoting in unused location fields, one each in 2008, 2009, 2013 and 2017 and two in 2010. The importer accepts a CSV quoting error only with exactly eleven comma-delimited fields, no quotes in the first six fields and a matching per-archive exception count. Any unexpected change halts the rebuild. Both rows with a missing code keep their city description. All 27,631 missing or invalid times go into the unknown-hour bucket while keeping the original month and fine.

The committed JSON includes per-member counts and per-offence monthly distributions by set fine. Each 25-element hourly array starts with midnight and ends with the unknown bucket. Tests compare the public artifact with the reviewed release pins and the count in the hub probe. The client also checks the distributions before display.

## Expand or customize

1. Edit the shortcuts or labels in [web/config.json](web/config.json). Each entry contains a code string, the exact normalized city description and a friendly label. Copy a pair from a group in the public JSON. Set baselineYearsBack to the preferred positive interval. Adding a shortcut does not limit the full selector. Tests exercise adding an extra entry. Under clock, opening and rush set the starting pair and Rush hour button as arrays of two local hours from 0 to 23. The rows value sets the initial offence limit. For another quiz pairing, append a distinct pair such as [13,20] to pairs. Keep rounds positive and no larger than the number of distinct non-tied pairs. Rebuild, run the checks below and test both comparison links.
2. For another complete year inspect the official resource inventory, read the current licence and download the ZIP privately. Verify the year, member list, encodings, daily coverage and unexpected fields. Independently count data rows and missing or invalid HHMM times, reconcile any footer, inspect every exceptional quote and compute the SHA-256 hash. Append a reviewed annual object to sources.json with the same keys as the adjacent year and set summary to true only when a database count trailer is present. Preserve prior releases. Stop and review any revision to a pinned file before changing the pin.
3. Update checked and rebuild. Run the following from the repository root with Python 3.12. The default command downloads the pinned annual ZIPs to temporary storage one at a time. For an offline run use the second command with reviewed files named YYYY.zip. The alternative uses three workers.

~~~sh
python3 scripts/refresh.py
python3 scripts/refresh.py --archives /path/to/archives --jobs 3
~~~

The output file is replaced only after all years pass. Review changes to web/data/ledger.json, update the detail, count and value in tool.json, the coverage here, tests tied to the latest year, and the hub catalogue entry. Do not commit source ZIPs. Earlier snapshots remain available in version control.

## Test and publish

Node 24 and Python 3.12 are used by the Pages workflow. The build and the data tests are offline. Install the browser test dependency and Chromium once before running the browser check.

~~~sh
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 tests/browser_smoke.py
python3 -m http.server --directory dist 8000
~~~

Open http://localhost:8000/ for a local preview. The smoke test uses a project subpath and checks mobile and desktop widths. CHROME_BIN can specify an existing Chromium. Keep dist and browser-checks out of commits.

Publish tested changes to main with Pages set to GitHub Actions. Verify the live ledger, shared links, CSV and catalogue metadata. Follow the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md), sync the practical guide in the hub with python3 scripts/sync_guides.py --tool parkingledger, regenerate catalogue outputs and confirm the published count and date in the data integrity monitor.

## [Vancouver · Street signs · 2020 to September 2026](https://coolcode.ca/parkingledger/#vancouver)

Contains information licensed under the [Open Government Licence – Vancouver](https://opendata.vancouver.ca/pages/licence/). The [completed archive](https://opendata.vancouver.ca/explore/dataset/parking-tickets-2020-2025/) supplies 2,472,917 records and the [separate current file](https://opendata.vancouver.ca/explore/dataset/parking-tickets/) adds 357,691 entries through September 30, 2026. Search 13,650 distinct street and block pairs. The city aggregates to 100-block units. This is the Parking Operations and Enforcement branch, including water tickets and excluding tickets issued by the police. Test rows are possible. Each recorded entry counts once. Neither current status, parking exposure, payment nor ticketing risk can be inferred.

Rank the exact street and block labels within each year's available period. Ties sort by street then block. Clicking a month filters both years to that month. Comparisons use the shared calendar months only, so 2026 versus 2025 at 800 Richards St compares 13,227 entries with 13,293. Group offences by bylaw and section. Some years have blank or inconsistent description text. For orientation the label uses the most common nonempty wording for each code across both downloads (alphabetical tiebreak). A missing block-year or code contributes zero recorded entries for that scope. Unpublished months remain unavailable.

### Expand or customize the Vancouver view

Run `python3 scripts/vancouver.py /path/to/parking-tickets-2020-2025.csv /path/to/parking-tickets.csv` or omit paths to download both exports. Check the separate quarterly file before adding a period. Verify each CSV’s SHA-256, annual totals, schema, coverage and last published month against the official index. A new ordering or revised record requires review. Update `scripts/vancouver.json` with the reviewed source pins and new capture date. Give each file mutually exclusive years, keeping incomplete periods in their own entry. Set the initial years, number of signs and search results per page in defaults. Rerun the script and keep the old dated files. The new JSON index links blocks by array position to numbered files of monthly counts and bylaw/section arrays. Ticket IDs are used only to test uniqueness. The browser fetches the index and just the selected block’s group. Update the index URL in `web/vancouver.mjs`, linked data, coverage, guide and regression tests, then run the test and publication steps above. This additional review does not affect Toronto's archive checks.

Original [publisher record](https://opendata.vancouver.ca/explore/dataset/parking-tickets-2020-2025/) and [download](https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/parking-tickets-2020-2025/records?select=block%2Cstreet%2Ccount%28%2A%29%20as%20n&group_by=block%2Cstreet&order_by=n%20desc&where=year%3D2025&limit=10). This is a separate, reviewed edition, with no change to the primary tool's refresh cadence. Selections stay in this tab unless you share the generated link.
