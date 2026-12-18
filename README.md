# Kyselykarttapalvelun PoC

Selainpohjainen paikkatietokyselysovellus, joka käyttää Esrin ArcGIS Onlinea
aineiston tallentamiseen. Käyttäjä täyttää vastaajan tiedot, piirtää
paikkatietokohteita, lisää niille ominaisuustiedot ja lähettää vastauksen
ArcGIS Onlineen. Keskeneräinen vastaus säilyy vain selaimen muistissa.
Kartta ja paikkatietojen käsittely toteutetaan ArcGIS Maps SDK for JavaScriptillä
(versio 5.1), joka ladataan Esrin CDN:stä.

## Projektin rakenne

```text
.
├── .github/workflows/       # Manuaaliset Pages-julkaisu- ja sulkemistyönkulut
├── docs/                    # Kyselyn muokkaus-, käyttö- ja testausohjeet
├── questionnaires/          # Kyselypohjat ja paikalliset .local.json-asetukset
├── scripts/                 # Julkaisurekisterin tarkistus ja sivuston koostaminen
├── src/
│   ├── app.js               # Asetusten lataus, kartta, lomake ja vastausten lähetys
│   └── styles.css           # Käyttöliittymän tyylit
├── tests/                   # Kyselyrekisterin koostamistestit
├── index.html               # Sivun runko ja ArcGIS Maps SDK:n CDN-lataus
└── README.md                # Projektin yleiskuvaus ja käyttöönotto
```

Kysely avataan tunnisteella, esimerkiksi
`https://pohjanmaan-liitto.github.io/kyselykarttapalvelu/?id=<tunniste>`.
Jokaisella kyselyllä on oma suora osoite; navigointivalikkoa ei tarvita.
Sivusto tukee usean kyselyn julkaisemista samanaikaisesti.
Demo-kyselyn käyttöliittymän kielen voi vaihtaa oikean yläkulman Suomi- ja
Svenska-painikkeilla. Kielivalinta kääntää kyselyn tekstit, mutta ei muuta
tallennettavia kenttäarvoja.

## Paikallinen käynnistys

Sovellus ei tarvitse paketinhallintaa tai build-vaihetta. Tarvitset Python 3:n
paikallista HTTP-palvelinta varten. PowerShellissä voit käyttää komentoa:

```powershell
py -m http.server 8000
```

Komentokehotteessa (CMD) käytä komentoa:

```cmd
python -m http.server 8000
```

Avaa sitten `http://localhost:8000/?id=demo-kysely`. Käynnistä palvelin
projektin juuresta, jossa `index.html` sijaitsee. Paikallinen kyselyasetus ja
muut testausohjeet ovat [kyselyohjeissa](docs/questionnaire_instructions.md).
Paikallisen asetuksen pitää sisältää kyselytunniste ja oikea ArcGIS-tason URL.
ArcGIS Maps SDK ja kartan taustakartta ladataan Esrin palveluista, joten
selaimella täytyy olla internet-yhteys.

### Paikallisen palvelimen vianmääritys

Jos `localhost`-osoite ei avaudu eikä terminaaliin tule sivupyynnön GET-riviä,
pysäytä palvelin painamalla Ctrl+C ja käynnistä se uudelleen sitomalla se
IPv4-loopback-osoitteeseen. Käytä PowerShellissä komentoa:

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Tai CMD:ssä:

```cmd
python -m http.server 8000 --bind 127.0.0.1
```

Avaa silloin `http://127.0.0.1:8000/?id=demo-kysely`.

## GitHub Pages ja kyselyiden hallinta

Pages-sivusto julkaistaan vain manuaalisesti. Push tai commit ei käynnistä
julkaisua. Julkaisu lukee GitHub Actions -repository variable -muuttujan
`QUESTIONNAIRE_REGISTRY_JSON`, jossa on kaikkien kyselyiden tunnisteet,
ArcGIS-tasojen URLit ja aktiivisuustilat. Se yhdistää tiedot versionhallittuihin
kyselypohjiin ja julkaisee koko sivuston kerralla.

Ota käyttöönotossa käyttöön seuraavat repository-asetukset:

1. Valitse **Settings > Pages > Build and deployment > Source > GitHub Actions**.
2. Luo kohdassa **Settings > Secrets and variables > Actions > Variables**
   repository variable nimeltä `QUESTIONNAIRE_REGISTRY_JSON`.
3. Aseta muuttujan arvoksi JSON-objekti, jossa avaimena on kyselyn tunniste:

   ```json
   {
     "demo-kysely": {
       "featureLayerUrl": "https://<arcgis-organisaatio>/arcgis/rest/services/<taso>/FeatureServer/0",
       "active": true
     }
   }
   ```

   Lisää rekisteriin merkintä jokaiselle kyselypohjalle, myös suljetuille
   kyselyille (`"active": false`). Tunnisteen on vastattava kyselypohjan `id`-
   arvoa. ArcGIS-tason URL ei ole salaisuus: selain käyttää sitä ja se päätyy
   julkaistuun asetustiedostoon. Älä lisää muuttujaan tai kyselypohjaan
   tunnuksia tai tokeneita.
4. Varmista repositoryn tai organisaation käytännöistä, ettei
   sulkemistyönkulun `GITHUB_TOKEN`-oikeutta `Actions: write` ole estetty.
   Julkaisutyönkulku lukee muuttujan suoraan Actionsin `vars`-kontekstista.

Molemmat työnkulut käynnistetään **Actions**-välilehdeltä `main`-haarassa.
Niitä ei voi käyttää muilta haaroilta.

- **Publish questionnaires** lukee rekisterin ja julkaisee kaikki kyselyt.
  Aktiivisten kyselyiden suorat linkit näkyvät ajon yhteenvedossa.
- **Deactivate questionnaire** sulkee tunnisteella valitun kyselyn, päivittää
  rekisterimuuttujan ja julkaisee koko sivuston uudelleen. Muut kyselyt säilyvät
  julkaistuina. Ajon yhteenveto muistuttaa poistamaan kyselyyn liitetyn ArcGIS
  Online -karttatason muokkausoikeudet; aineiston säilytys tai arkistointi
  tehdään ArcGIS Onlinessa erikseen.

Uuden kyselyn JSON-pohja ja rakenne lisätään versionhallintaan, ja
`QUESTIONNAIRE_REGISTRY_JSON` on pidettävä ajan tasalla. Julkaisu epäonnistuu,
jos kyselypohjien ja rekisterin tunnisteet eivät täsmää. Yksityiskohtaiset
ohjeet ovat [kyselyohjeissa](docs/questionnaire_instructions.md).

## Testit

Rekisterin koostamistestit voi suorittaa Python 3:lla:

```powershell
python -m unittest discover -s tests -v
```
