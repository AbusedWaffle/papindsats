# Skabelonmodul

`skabeloner.bundle.js` kan indlæses direkte i browseren, også fra en lokal fil. Den lægger `PapindsatsSkabeloner.lavSkabelonerPdf(data)` på `window` og returnerer PDF-bytes.

`data.qrUrl` er det link, QR-koden skal indeholde.

Hver del i `data.dele` har `nr`, `type`, `antal`, `laengde`, `bredde`, valgfri `slidser` med `center`, `bredde`, `dybde` og `fra` (`"top"` eller `"bund"`), valgfri `foldelinjer` og valgfri `omrids` som hjørnepunkter `[u, v]`.

Se `eksempel-data.js` og `eksempel.html`.
