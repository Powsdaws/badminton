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

Generatoren bruger en *beam search*. Den bygger skemaet runde for runde, men holder op til 300 delvise skemaer i gang på én gang og beholder hele tiden dem med mindst "ufairhed". På den måde kan den planlægge frem, fx hvornår pause-makkere skal skifte.

Reglerne, i prioriteret rækkefølge:

1. Alle får lige mange pauser, og ingen holder pause to runder i træk.
2. Kampe i træk:
   - **5 spillere:** altid præcis 4 kampe mellem hver pause.
   - **6 spillere:** højst 3 kampe i træk, helst 2–3 mellem pauserne.
3. **6 spillere:** ny pause-makker hver gang, og pause-par spredes.
4. Makkere og modstandere fordeles jævnt.

Med 6 spillere kan man ikke både altid få 2–3 kampe mellem pauserne og få en ny pause-makker hver gang. I gennemsnit spiller man præcis 2 kampe mellem pauserne. Den eneste måde at skifte pause-makker på er derfor, at nogen af og til kun får 1 kamp mellem to pauser. Generatoren holder det på højst 1–2 gange pr. spiller ved 15 runder.

Standarden er 15 runder med kampe til 15 (ca. 8 min pr. runde, i alt ca. 2 timer). Det går perfekt op: med 4 spillere er alle makkere 5 gange, med 5 spillere 3 gange og med 6 spillere 2 gange, og med 6 spillere bruges alle 15 pause-par præcis én gang.

Samme seed giver altid samme skema. "Bland rækkefølgen" vælger et nyt seed.

