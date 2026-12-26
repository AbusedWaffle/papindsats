# Papindsats

**Åbn appen her:** https://abusedwaffle.github.io/papindsats/

En PWA, der laver printbare A4-skabeloner til papindsatser i kasser.

## Sådan bruger du den
1. Åbn linket på telefon eller computer.
2. Indtast kassens indvendige længde, bredde og højde. Hvis bunden er mindre end toppen, kan du også angive bundmål.
3. Vælg antal niveauer og højden på hvert niveau. Niveauerne er gitre oven på hinanden, adskilt af en vandret skilleplade.
4. Angiv slidsafstanden, fx 50 mm, og papykkelsen. Skillepladerne kan have deres egen tykkelse.
5. Vælg gitter eller en enkelt væg. En enkelt væg kan låses med slidser eller stå frit.
6. Hvis kassen er smallere i bunden, vælg om indsatsen skal være firkantet ud fra kassens bund, firkantet ud fra niveauets bund, eller følge kassens skrå væg.
7. Vælg hvilke strimler der skal med, enten ved at klikke i 3D-visningen eller med Alle, Hver 2. eller Hver 3. Alle mulige slidser vises på de strimler, der er valgt.
8. Brug skyderen til at skjule de øverste niveauer, så de nederste kan ses.
9. Hent PDF'en med skabelonerne i 1:1.

## Det står på de printede ark
Hvert ark har målestok, type, nummer, kassens mål og en QR-kode, der åbner appen med samme opsætning. Lange strimler og store plader deles over flere A4-ark med samlemærker. Hvert ark har et kontrolmål på 100 mm.

Inde på selve delen står nummeret og, når der er plads, de vigtigste mål og en QR-kode, så delen kan kendes igen, når skabelonen er klippet ud. Er der ikke plads til teksten, står nummeret og QR-koden. På lave strimler står kun nummeret.

## Kør lokalt
Appen er statiske filer. Åbn mappen med en lokal webserver, fx:

```
python3 -m http.server 8765
```

og gå til http://localhost:8765/
