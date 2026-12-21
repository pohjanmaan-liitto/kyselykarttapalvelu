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
paikallista HTTP-palvelinta varten. Käynnistä palvelin projektin juuresta,
jossa `index.html` sijaitsee. Käynnistä vain yksi palvelin kerrallaan.
Käytä komentokehotteessa (CMD) komentoa:

```cmd
python -m http.server 8000
```

Avaa sitten `http://localhost:8000/?id=demo-kysely`. Jätä palvelinterminaali
auki testauksen ajaksi: se näyttää selaimen pyynnöt `GET`-riveinä. Paikallinen
kyselyasetus ja muut testausohjeet ovat
[kyselyohjeissa](docs/questionnaire_instructions.md).
Paikallisen asetuksen pitää sisältää kyselytunniste ja oikea ArcGIS-tason URL.
ArcGIS Maps SDK ja kartan taustakartta ladataan Esrin palveluista, joten
selaimella täytyy olla internet-yhteys.

### Palvelimen sulkeminen

Kun lopetat testauksen tai haluat käynnistää palvelimen uudelleen, siirry
palvelimen käynnistäneeseen terminaaliin ja paina `Ctrl+C`. Odota, että
komentokehote palautuu. Palvelin on silloin pysäytetty. Älä käynnistä samaa
porttia käyttävää toista palvelinta ennen kuin edellinen on pysäytetty.

### Paikallisen palvelimen vianmääritys

Jos sivu ei avaudu eikä palvelinterminaaliin tule `GET`-riviä, selain ei ole
saanut yhteyttä kyseiseen palvelimeen. Tarkista ensin, että osoitteessa on
kyselytunniste ja että käytät samaa porttia kuin palvelimen käynnistyskomennossa.
Pysäytä mahdollinen vanha palvelin sen omassa terminaalissa `Ctrl+C`:llä.
Käynnistä sitten vain yksi palvelin sitomalla se IPv4-loopback-osoitteeseen.

```cmd
python -m http.server 8000 --bind 127.0.0.1
```

Avaa silloin `http://127.0.0.1:8000/?id=demo-kysely`.

Jos palvelimen käynnistys ilmoittaa, että osoite tai portti on jo käytössä,
portissa saattaa olla vielä toinen palvelin. Älä käynnistä useita palvelimia
peräkkäin eri terminaaleihin. Jos et löydä alkuperäistä palvelinterminaalia,
etsi porttia 8000 kuuntelevan prosessin tunniste CMD:ssä:

```cmd
netstat -ano -p tcp | findstr LISTENING | findstr :8000
```

Rivin viimeinen numero on PID-tunniste. Tarkista Tehtävienhallinnan
**Tiedot**-välilehdeltä, että kyseinen PID on tämän kyselyn `python.exe`-palvelin
(`python -m http.server 8000`). Lopeta vain tämä prosessi Tehtävienhallinnasta
tai CMD-komennolla (korvaa `<PID>` rivillä näkyvällä numerolla):

```cmd
taskkill /PID <PID> /F
```

Älä pysäytä muita Python-prosesseja. Jos portti 8000 on toisen sovelluksen
käytössä, voit käynnistää kyselypalvelimen esimerkiksi porttiin 8001:

```cmd
python -m http.server 8001 --bind 127.0.0.1
```

Käytä silloin osoitetta `http://127.0.0.1:8001/?id=demo-kysely`.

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
4. Varmista, että repositoryyn asennetulla GitHub Appilla on oikeus päivittää
   Actions-repositorymuuttujia ja että sen yksityinen avain on tallennettu
   salaisuutena `QUESTIONNAIRE_APP_PRIVATE_KEY`. Molemmat työnkulut luovat
   avaimella väliaikaisen asennustokenin rekisterimuuttujan päivittämiseen.

Molemmat työnkulut käynnistetään **Actions**-välilehdeltä `main`-haarassa.
Niitä ei voi käyttää muilta haaroilta.

- **Publish questionnaires** kysyy puolipisteellä erotellun listan
  julkaistavien kyselyiden tunnisteista, esimerkiksi `demo-kysely;kysely-2`.
  Listan kyselyt asetetaan aktiivisiksi ja kaikki muut rekisterissä olevat
  kyselyt passiivisiksi. Muuttuja päivitetään ennen koko sivuston julkaisua.
  Aktiivisten kyselyiden suorat linkit näkyvät ajon yhteenvedossa. Yhteenveto
  listaa myös ne aiemmin aktiiviset kyselyt, jotka asetettiin passiivisiksi,
  ja muistuttaa poistamaan niiden ArcGIS Online -karttatasojen
  muokkausoikeudet. Työnkulku ei poista oikeuksia automaattisesti.
- **Deactivate questionnaire** kysyy puolipisteellä erotellun listan
  suljettavista tunnisteista samalla tavalla, esimerkiksi
  `demo-kysely;kysely-2`. Vain listatut kyselyt asetetaan passiivisiksi; muiden
  tila säilyy ennallaan. Työnkulku päivittää muuttujan ja julkaisee koko
  sivuston uudelleen. Ajon yhteenveto muistuttaa poistamaan jokaisen suljetun
  kyselyn ArcGIS Online -karttatason muokkausoikeudet; aineiston säilytys tai
  arkistointi tehdään ArcGIS Onlinessa erikseen.

Uuden kyselyn JSON-pohja ja rakenne lisätään versionhallintaan, ja
`QUESTIONNAIRE_REGISTRY_JSON` on pidettävä ajan tasalla. Julkaisu epäonnistuu,
jos kyselypohjien ja rekisterin tunnisteet eivät täsmää. Yksityiskohtaiset
ohjeet ovat [kyselyohjeissa](docs/questionnaire_instructions.md).

## Testit

Rekisterin koostamistestit voi suorittaa Python 3:lla:

```cmd
python -m unittest discover -s tests -v
```
