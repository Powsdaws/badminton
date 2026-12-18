# Badminton-rotation

En lille statisk side, der laver et printbart rotationspapir til badminton double på én bane, for 4, 5 eller 6 spillere.

- Kampe og pauser fordeles jævnt, og ingen holder pause to runder i træk.
- Makkere og modstandere fordeles så jævnt som muligt.
- Navne kan skrives ind, eller felterne kan stå tomme, så navnene skrives på papiret i hånden.
- Siden vælger selv den tætteste opsætning, der kan være på én A4-side (op til 24 runder).
- Knappen "Print / gem som PDF" bruger browserens printdialog.

## Filer

| Fil | Indhold |
|---|---|
| `index.html` | Siden |
| `style.css` | Layout på skærm og på print (A4) |
| `app.js` | Kontroller og opbygning af papiret |
| `schedule.js` | Skema-generatoren (virker både i browseren og i Node) |
| `test/schedule.test.js` | Tjekker, at skemaerne er fair |

Der er ingen build-trin og ingen afhængigheder.

## Kør lokalt

```powershell
python -m http.server 5180
```

Åbn derefter http://localhost:5180. Man kan også bare dobbeltklikke på `index.html`.

## Tests

```powershell
node --test
```

## Sådan fungerer generatoren

Generatoren bygger skemaet runde for runde. For hver runde vælger den den kamp, der koster mindst "ufairhed": pauser til dem, der har haft færrest, ingen pause to gange i træk, og nye makkere og modstandere frem for gentagelser. Det gøres 600 gange med forskellig tilfældig rækkefølge, og det bedste skema beholdes. Samme seed giver altid samme skema. "Bland rækkefølgen" vælger et nyt seed.

## Hosting på GitHub Pages med eget domæne

1. Opret et repo på GitHub, fx `badminton`, og push koden.
2. Gå til **Settings → Pages**. Vælg **Deploy from a branch**, branch `main` og mappen `/ (root)`.
3. Skriv `badminton.mariusholm.dk` under **Custom domain**. Filen `CNAME` i repoet gør det samme.
4. Opret en DNS-post hos den udbyder, du har domænet hos:

   | Type | Navn | Værdi |
   |---|---|---|
   | CNAME | `badminton` | `<dit-github-brugernavn>.github.io` |

5. Når DNS-posten virker, som regel inden for en time, slår du **Enforce HTTPS** til.
