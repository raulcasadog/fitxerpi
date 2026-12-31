# Fitxer PI — Cercador de biblioteques (Préstec Interbibliotecari)

Web estàtica per consultar si una biblioteca de la Xarxa de Biblioteques Municipals
pot rebre i servir peticions de préstec interbibliotecari, el seu codi PI i la
freqüència de recollida.

## Estructura del projecte

```
fitxer-pi-web/
├── index.html          → pàgina principal (cercador)
├── style.css            → estils
├── app.js                → lògica de cerca i càlcul d'estat (obert/tancat)
├── privacy.html          → política de privacitat (necessària per AdSense)
├── data/
│   └── biblioteques.json → dades de totes les biblioteques
└── README.md
```

## Com publicar-ho a GitHub Pages (pas a pas)

1. **Crea un repositori nou a GitHub** (per exemple, `fitxer-pi`).
   - Pot ser públic (necessari si tens un compte GitHub gratuït i vols Pages gratis).

2. **Puja tots els fitxers d'aquesta carpeta** al repositori, mantenint l'estructura
   (especialment la carpeta `data/`).
   - Pots fer-ho arrossegant els fitxers des de la interfície web de GitHub
     ("Add file" → "Upload files"), o amb `git`:
     ```bash
     git init
     git add .
     git commit -m "Primera versió del cercador"
     git branch -M main
     git remote add origin https://github.com/EL_TEU_USUARI/fitxer-pi.git
     git push -u origin main
     ```

3. **Activa GitHub Pages**:
   - Vés a `Settings` (Configuració) del repositori.
   - Al menú lateral, clica `Pages`.
   - A "Source" (Origen), selecciona la branca `main` i la carpeta `/ (root)`.
   - Desa. En un parell de minuts la web serà accessible a:
     `https://EL_TEU_USUARI.github.io/fitxer-pi/`

4. **(Opcional) Domini propi**: a la mateixa pantalla de `Pages` pots afegir un
   domini personalitzat (p. ex. `fitxerpi.cat`) al camp "Custom domain", un cop
   l'hagis comprat en un registrador (Namecheap, OVH, etc.) i hagis configurat
   els registres DNS que GitHub indica.

## Com actualitzar les dades quan surti un PDF nou

1. Obre `data/biblioteques.json`.
2. Per a cada biblioteca amb canvis (nou tancament, reobertura, canvi de
   freqüència...), edita els camps corresponents:
   - `"estat"`: `"obert"`, `"tancat"`, `"restringit"` o `"no_actiu"`
   - `"tancament_fi"`: data en format `"AAAA-MM-DD"` si se sap quan reobrirà,
     o `null` si és "fins a nou avís"
   - `"observacions"`: text lliure que es mostra a la fitxa
3. Puja el fitxer canviat al repositori (o demana'm que et regeneri el JSON
   sencer a partir del PDF nou i substitueix-lo).
4. GitHub Pages es torna a publicar automàticament en pujar els canvis —
   no cal tornar a activar res.

## Calendari de tancaments d'estiu

A més del sistema de tancaments manuals (`estat` / `tancament_fi` /
`observacions`), cada biblioteca pot tenir un camp `tancaments_estiu`amb
una llista de períodes concrets (una setmana o més) en què tanca per
vacances. La web comprova sola, cada vegada que es consulta, si la data
d'avui cau dins d'algun d'aquests períodes:

```json
"tancaments_estiu": [
  {"inici": "2026-08-03", "fi": "2026-08-23"}
]
```

Aquestes dades venen del document "Préstec interbibliotecari - Vacances
estiu" que la Diputació publica cada estiu amb un calendari setmanal
(graella amb caselles pintades de groc = tancada aquella setmana). Quan
surti una versió nova d'aquest PDF, envia-me'l i te'n regenero el bloc
sencer.

Els dos sistemes conviuen sense conflicte: si una biblioteca ja està
marcada com a tancada manualment (`estat: "tancat"`), es manté tancada
independentment del calendari d'estiu; si no, la web mostra automàticament
"Tancada" només durant les setmanes de vacances marcades, i torna a
"Oberta" sola en acabar-les.

## Enllaç a la web oficial de cada biblioteca

En lloc de mostrar horaris detallats (que canvien molt sovint i són difícils
de mantenir), la fitxa de cada biblioteca mostra un enllaç directe a la seva
pàgina web oficial, on l'ajuntament corresponent ja manté els horaris
actualitzats. Aquest enllaç ve del mateix portal de dades obertes de la
Diputació de Barcelona, i es guarda dins del camp `"horaris"` (per
compatibilitat amb el codi existent) amb aquesta forma:

```json
"horaris": {
  "web": "https://www.exemple.cat/biblioteca",
  "font": "do.diba.cat",
  "actualitzat": "2026-07-24"
}
```

Com que un enllaç web gairebé mai canvia, no cal actualitzar-ho gaire sovint.

### Horaris especials (Nadal, etc.)

El camp opcional `horari_especial` es manté a mà i no el toca cap workflow. Els
dies que cobreix, mana sobre l'horari setmanal; passat l'últim dia, desapareix sol:

```json
"horari_especial": {
  "titol": "Horari de Nadal",
  "periodes": [{"inici": "2026-12-24", "fi": "2026-12-24", "hores": "De 9.30 h a 14 h"}]
}
```

## Actualització automàtica (GitHub Actions)

Hi ha dos workflows que s'executen sols i publiquen si hi ha canvis:

- **"Actualitza horaris de biblioteques"** (`sync-horaris.yml` → `scripts/sync-horaris.js`):
  cada dilluns llegeix l'API de dades obertes de la Diputació (do.diba.cat) i
  actualitza el camp `horaris` (horari d'hivern i d'estiu, data d'inici de cada
  temporada, observacions, telèfon, correu, adreça i webs). Si l'API falla o
  torna menys de 200 biblioteques, no toca res.
- **"Actualitza avisos de biblioteques"** (`sync-avisos.yml` → `scripts/sync-avisos.js`):
  dilluns i dijous llegeix la fitxa de cada biblioteca a la Biblioteca virtual
  i desa els avisos puntuals (horaris de Nadal, tancaments, vagues…) al camp
  `avisos`. Si la web no respon, ho torna a provar fins a 4 vegades en uns 20 minuts.
  Si les comprovacions de `resum-avisos.js` fallen, no publica res.

Per executar-los a mà: pestanya **Actions** → tria el workflow → **Run workflow**.
Si no marques "Publicar", només fan la prova i mostren el resultat.

⚠️ `scripts/sync-web.js` és antic: substitueix tot el camp `horaris` i
n'esborraria els horaris. No s'ha de fer servir; `sync-horaris.js` ja
actualitza també els enllaços web.

## Provar-ho en local abans de publicar

Com que `app.js` carrega `data/biblioteques.json` amb `fetch`, obrir
`index.html` fent doble clic (`file://`) no funcionarà en alguns navegadors.
Per provar-ho en local, executa un petit servidor des d'aquesta carpeta:

```bash
python3 -m http.server 8000
```

I obre `http://localhost:8000` al navegador.
