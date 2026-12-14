# Sri Lanka audience map

`sri-lanka.json` contains public boundary geometry only. Private audience totals come from the authenticated directory analytics API.

The geometry is an adapted database under [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Attribution: **© OpenStreetMap contributors, Wambacher / geoBoundaries**. See [OpenStreetMap copyright](https://www.openstreetmap.org/copyright). The downloadable JSON retains source metadata and is served alongside the map.

Both boundary datasets represent **2017**, pinned to geoBoundaries revision `9469f09`. They are simplified and projected into SVG coordinates; district/province names are crosswalked to the Department of Census and Statistics catalogue codes. The generator validates that all 9 provinces and 25 districts map exactly once.

| Layer | Metadata | Input SHA-256 |
| --- | --- | --- |
| Provinces | [LKA ADM1](https://www.geoboundaries.org/api/current/gbOpen/LKA/ADM1/) | `aef852a66d3502fa98d02e0c361ab7aef614cfd62f7f05d7c8da1f16dfa6f4d0` |
| Districts | [LKA ADM2](https://www.geoboundaries.org/api/current/gbOpen/LKA/ADM2/) | `90c7e2940f78f85d9810a1f0915627b660a2b6efe381c2becf245b4cbaa8286c` |

The exact input URLs are included in `sri-lanka.json`. Reproduce using `aplus_kids_api/tools/prepare_directory_locations.py` from the repository root, with the pinned DCS workbook and geometry inputs described by its command-line help. Never replace an applied database seed migration; catalogue updates need a new migration or the reviewed locality workflow.
