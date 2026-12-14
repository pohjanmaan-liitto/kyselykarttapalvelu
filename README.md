# Kyselykarttapalvelun PoC

Selainpohjaisen ja Esrin ArcGIS Online backendin päälle rakennetun paikkatietojen kyselemiseen kehitetyn karttasovelluksen Proof Of Concept. Sovelluksen avulla voi täyttää vastaajan tiedot, piirtää
paikkatietokohteita, liittää niihin ominaisuustietoja ja säilyttää kohteita
paikallisesti sovelluksen muistissa. Lopuksi luodut paikkatietokohteet voi lähettää
ArcGIS Onlineen. Paikallinen keskeneräinen vastaus ei säily sivun päivityksen yli.

## Julkinen demokysely

Demokyselyn julkinen vastausosoite on:

- https://pohjanmaan-liitto.github.io/kyselykarttapalvelu/?id=demo

Kysely avataan URL-parametrilla `?id=demo`. Avaa osoite tavallisessa selaimessa tai
vastaanottajan selaimessa, täytä vastaajan tiedot, piirrä alue ja lähetä vastaus
**Lähetä vastaus ArcGIS Onlineen**-painikkeella. Testivastausten tiedot tallentuvat
linkitettyyn ArcGIS hosted feature layeriin.

Julkinen palveluosoite ei ole salaisuus. Testikyselyn Hosted Feature Layerin
muokkausoikeudet ja kyselyn `active`-taso on pidettävä erillään, jotta demoa
voidaan sulkea tarvittaessa kahdessa vaiheessa.

GitHub Pages otetaan käyttöön repositoryn asetuksista:

1. Avaa repositoryn **Settings > Pages**.
2. Valitse **Build and deployment > Source** kohdan alta **GitHub Actions**.
3. Säilytä main-haara lähteenä.
4. Avaa **Actions** ja käynnistä tarvittaessa **Publish questionnaire demo**
   -työnkulku uudelleen workflow dispatch -painikkeesta.

Kun Pages on otettu käyttöön, julkaisutyönkulku päivittää osoitteen
GitHub Actionsin ja GitHub Pagesin yhdistetyllä julkaisulla.

## Tiedostorakenne

```text
.
├── questionnaires/
│   ├── demo.json       # Versionhallittu esimerkkikysely, URL-paikkamerkit
│   └── demo.local.json # Paikallinen asetustiedosto (gitignoressa)
├── index.html        # Sivun runko ja ArcGIS Maps SDK:n CDN-lataus
├── src/
│   ├── app.js        # Konfiguraation tulkinta, kartta, digitointi ja vastaus
│   └── styles.css    # Kartan, lomakkeiden ja painikkeiden tyylit
├── .gitignore        # Jättää paikalliset kyselyasetukset versionhallinnan ulkopuolelle
└── README.md         # Käynnistys- ja testausohjeet
```

## Käynnistäminen paikallisesti

Sovellus ei tarvitse paketinhallintaa tai build-vaihetta. Tarvitset Python 3:n,
joka sisältää paikallisen HTTP-palvelimen.

1. Avaa projektikansio VS Codessa.
2. Avaa VS Coden terminaali projektikansion juureen.
3. Käynnistä palvelin:

   ```powershell
   py -m http.server 8000
   ```

   Jos `py`-komentoa ei löydy, kokeile `python -m http.server 8000`.
4. Avaa selainosoite [http://localhost:8000/?id=demo](http://localhost:8000/?id=demo).
5. Pysäytä palvelin terminaalissa näppäinyhdistelmällä `Ctrl+C`.

Käynnistä palvelin projektikansion juuresta, jossa `index.html` sijaitsee.
Kyselyasetusten on oltava `questionnaires`-kansiossa.
Käytä paikallista HTTP-palvelinta `file://`-osoitteen sijaan, jotta selain voi
ladata kyselyn asetustiedoston. Kyselytunniste on pakollinen; ilman sitä
sovellus näyttää virheilmoituksen. ArcGIS Maps SDK ja kartan taustakartta
ladataan Esrin palveluista, joten selaimella täytyy olla internet-yhteys.
Jos sovellus ei näytä viimeisimpiä käyttöliittymämuutoksia, päivitä sivu
pakotetusti näppäimillä `Ctrl+F5`.

## Uuden kyselyn luominen ja asetusten muokkaaminen

Sovellus lukee URL-parametrin `id` perusteella tiedoston
`questionnaires/<id>.json`. Esimerkiksi `?id=demo` lataa
`questionnaires/demo.json`. URL-osoitteessa pitää olla täsmälleen yksi `id`
-parametri. Tunnisteessa saa käyttää pieniä ASCII-kirjaimia, numeroita ja
väliviivoja; tunnisteen pitää alkaa ja päättyä kirjaimeen tai numeroon.
Oletuskyselyä ei ole. Uuden kyselyn lisääminen onnistuu lisäämällä uuden
tunnisteen mukainen JSON-tiedosto; sovelluksen lähdekoodia tai erillistä
kyselyrekisteriä ei tarvitse muuttaa.

Kun sovelluksen osoite on `localhost`, `127.0.0.1` tai `::1`, sovellus käyttää
ensisijaisesti vastaavaa `questionnaires/<id>.local.json`-tiedostoa, jos se on
olemassa. Luo esimerkiksi `questionnaires/demo.local.json` kopioimalla
`demo.json` ja korvaamalla paikkamerkit paikallisilla ArcGIS-palveluosoitteilla.
`.local.json`-tiedostot ovat gitignoressa, eikä niitä tule lisätä
versionhallintaan. Muilla osoitteilla paikallista asetusta ei haeta.

Versionhallittu demo.json sisältää julkisesti käytettävät ArcGIS Online
-palveluosoitteet. Lisäksi voidaan käyttää demo.local.json-tiedostoa
paikallisessa kehityksessä. local-tiedosto on gitignoressa.

Palveluosoitteita ei pitäisi korvata salaisuuksilla: selain tarvitsee osoitteet
ladataakseen kartan tausta-aineiston ja lähettääkseen vastauksen. Salaisuuksia,
yksityisten järjestelmien tunnuksia tai henkilökohtaisia pääsyoikeuksia ei pidä
lisätä kyselyn asetustiedostoon.

Lomakkeet, pakollisten
kenttien tarkistus, kohteiden taulukko, muokkausnäkymä ja ArcGIS-lähetyksen
ominaisuustiedot muodostetaan samoista kenttämäärityksistä.

- `appTitle` ja `questionnaire.introduction` määrittävät otsikon ja esittelytekstin.
- `questionnaire.steps` määrittää kolmen työvaiheen nimet.
- `questionnaire.respondent.fields` määrittää vastaajan kentät.
- `questionnaire.geometryType` valitsee `point`-, `polyline`- tai `polygon`-geometrian.
- `questionnaire.features.fields` määrittää digitoitavan kohteen ominaisuuskentät.
- Kentän `name` on myös ArcGIS Feature Layerin kentän nimi. Tuettuja kenttätyyppejä
  ovat `text`, `textarea`, `number`, `date`, `email`, `tel` ja `select`.
  Valintakentälle määritellään `options`-lista, jossa `value` tallentuu ja
  `label` näytetään vastaajalle.
- `required` ohjaa pakollisuutta. `validation` voi sisältää esimerkiksi
  `minLength`, `maxLength`, `min`, `max`, `step` tai `pattern`-rajoitteita.
  `helpText` näyttää kentän alla ohjeen.
- `questionnaire.help` sisältää digitointi- ja geometrian muokkausohjeet.
- `questionnaire.geometryMeasurements` määrittää johdetun mittaustiedon:
  polygonille pinta-alan ja viivalle pituuden. Pisteelle mittausta ei näytetä.
  Yksiköt ovat ArcGISin geodeettisen mittausoperaattorin yksiköitä ja
  `precision` määrittää näytettävien desimaalien määrän.
- `map.initialView` tukee joko keskipistettä ja zoomia (`type: "center"`) tai
  rajauslaatikkoa (`type: "extent"`, järjestyksessä xmin, ymin, xmax, ymax).
  Rajauslaatikon oletuskoordinaattijärjestelmä on WKID 3857; sen voi määrittää
  `wkid`-arvolla. `map.backgroundLayers` on lista itsenäisiä GeoJSON- tai
  ArcGIS Feature Layer -taustatasoja. `type` on `geojson` (oletus) tai
  `feature`; `url` on GeoJSON-tiedostopolku tai ArcGISin yksittäisen
  palvelutason REST-osoite. Kullekin määritetään otsikko, geometriatyyppi,
  piirrostyyli, oletusnäkyvyys sekä lähde- ja lisenssitiedot.
- `active` määrittää, onko kysely avoinna vastauksille.
- `featureLayerUrl` osoittaa tallennuskohteeseen. Julkisessa esimerkkiasetuksessa
  se on muuttujapaikkamerkki; paikallisessa asetuksessa käytetään oikeaa URL:ia.
- `systemFields` nimeää sovelluksen paikallisen kohdetunnisteen ja vastauksen tunnistekentän.

Esimerkiksi valintakenttä:

```json
{
  "name": "hanke_tila",
  "label": "Hankkeen tila",
  "type": "select",
  "required": true,
  "placeholder": "Valitse tila",
  "options": [
    { "value": "suunnitteilla", "label": "Suunnitteilla" },
    { "value": "valmis", "label": "Valmis" }
  ]
}
```

`questionnaires/demo.json` sisältää nykyisen PoC:n asetukset, kuten
`geometryType: "polygon"`, pakolliset vastaajan nimikentät, hankekentät,
tilavalikon vaihtoehdot sekä polygonin pinta-alan asetukset. Uuden kyselyn
asetukset voi luoda kopioimalla tämän JSON-tiedoston ja muokkaamalla sisältöä.
Kyselyn `active`-arvolla `false` kysely suljetaan; sovellus ei tällöin tarjoa
vastaustoimintoja eikä lähetä vastauksia.

## Demokyselyn sulkeminen

Demokysely suljetaan kahdessa vaiheessa, jotta käyttöliittymä ei enää esitä
lähetyspainiketta ja suora ArcGIS-pyyntö myöskään voi lisätä aineistoa.

1. Vaihda julkaisussa käytettävän `questionnaires/demo.json`-tiedoston
   `"active": true` arvoksi `"active": false`. Tee muutos uuteen git-kommittiin
   ja julkaise se GitHub Pagesiin. Tämä estää vastaustoiminnot kyselyn
   selainkäyttöliittymässä.
2. Avaa kyselyyn linkitetyn hosted feature layerin asetukset ArcGIS
   Onlineissa. Sulje tason julkinen muokkausoikeus poistamalla lisäys-,
   päivitys- ja poistotoiminnot tai tekemällä taso vain lukutilaan. Tämä estää
   aineiston muokkauksen myös suoraan ArcGIS-palveluun tehdyiltä pyynnöiltä.

Sovelluksen `active: false` asetus ei yksinään estä ArcGIS REST -rajapinnan
suoraa käyttöä. Vastaavasti palvelutason muokkausoikeuksien sulkeminen ei
poista kyselyä julkaistulta sivulta. Sulje siis aina
molemmat tasot. Älä poista hosted feature layeria heti testauksen jälkeen,
jos testivastaukset ja niihin liittyvä ongelmatarkastus on tarpeen säilyttää.

Kenttien nimien pitää olla yksilöllisiä, ja tallennettavien kenttien pitää
löytyä Feature Layerin skeemasta. Muuta määritykseen sopivaksi myös
`featureLayerUrl` ja `systemFields` ennen kyselyn käyttöönottoa uudella
palvelutasolla.

**Julkisesti ladattavaan asetustiedostoon ei pidä lisätä salaisuuksia tai yksityisiä tunnuksia.**

## Tausta-aineistot

Sovellus hakee tausta-aineistot organisaation ArcGIS-ympäristössä isännöidyistä
aineistoista. Tausta-aineistojen näkyvyyttä voi hallita kartan
**Karttatasot**-paneelissa. Aineistojen alkuperä ja lisensointitiedot ovat näkyvissä samaisessa paneelissa.

## Vastaajatietojen ja aluekohteen testaus

1. Käynnistä paikallinen palvelin yllä olevilla ohjeilla ja avaa sovellus.
2. Varmista, että aluksi vaihe 1 on aktiivinen ja vaiheet 2 ja 3 ovat lukittuina.
   **Luo aluekohde**-painike ei näy ennen vastaajatietojen tallennusta.
   Sovelluksen ohje- ja tilaviestit näkyvät otsakealueella vaihetietojen
   vieressä.
3. Avaa **Vastaajan tiedot**, täytä nimi ja organisaatio. Siirtymispainike
   aktivoituu vasta molempien tietojen täyttämisen jälkeen.
4. Valitse **Tallenna vastaajan tiedot**. Vaihe 2 avautuu, mutta digitointi ei
   ala automaattisesti. Tilaviesti ohjaa aloittamaan valitsemalla **Luo aluekohde** ja mainitsee **Digitointiohjeet**-painikkeen. Karttaa voi siirtää
   hiirellä vetämällä ja lähentää tai loitontaa +-painikkeilla tai hiiren
   rullalla. Piirrä alue vasemmalla hiiren painikkeella vähintään kolmella
   erillisellä pisteellä. Päätä piirto Enter-näppäimellä tai Sketchin muulla
   oletustoiminnolla.
5. Täytä hankkeen nimi ja tila. Kuvaus on vapaaehtoinen. Tallenna kohde.
6. Tarkista, että alue jää näkyviin kartalle, onnistumisilmoitus kertoo
   kohteiden määrän ja vaihe 3 avautuu vasta ensimmäisen kohteen tallennuksen
   jälkeen. **Luo aluekohde** mahdollistaa lisäpolygonien piirtämisen samoilla
   vastaajan tiedoilla.
7. Valitse **Tarkastele luotuja kohteita** otsikon alta. Taulukossa näkyvät
   luotujen kohteiden tunnisteet, hankkeen nimi, tila, kuvaus ja pinta-ala
   neliökilometreinä. Pinta-ala lasketaan geodeettisesti ja näytetään kahden
   desimaalin tarkkuudella. Vastaajan tiedot ja vastaus-ID eivät näy
   käyttöliittymässä.
8. Muokkaa hankkeen nimeä, tilaa tai kuvausta napsauttamalla solun kynäkuvaketta.
   Tallenna muutos tallennuskuvakkeesta tai peruuta solun muokkaus
   rastikuvakkeesta. Nimen ja tilan on oltava täytettyinä; tekstikentissä on
   256 merkin raja.
9. Muokkaa polygonin muotoa rivin **Muokkaa geometriaa**
   -painikkeesta. Siirrä verteksiä vetämällä, lisää verteksi napsauttamalla
   katkoviivaa tai poista verteksi napsauttamalla sitä hiiren oikealla
   painikkeella. Geometrian muokkauksen aikana otsakkeen **Geometrian muokkausohjeet** -painikkeesta saa lisäohjeita. Aluetta voi myös siirtää.
   Valitse kartan **Tallenna geometria** tallentaaksesi tai **Peruuta**
   hylätäksesi muutoksen. Pinta-ala lasketaan uudelleen geometrian tallennuksen
   yhteydessä. Muutokset vaikuttavat vain sovelluksen muistissa olevaan vastaukseen ja
   sisältyvät ArcGIS Onlineen vasta, kun lähetät vastauksen vaiheessa 3.
10. Poista kohde rivin **Poista kohde** -painikkeesta. Kartalla näkyvä
    geometria poistuu ja taulukon kohdemäärä päivittyy. Jos poistat viimeisen
    kohteen, vastauslähetys lukittuu, kunnes luot uuden kohteen.
11. Avaa **Digitointiohjeet**-painike ja varmista, että ohjeessa kerrotaan
   taitepisteistä, Enterillä viimeistelystä, peruuttamisesta ja
   virheilmoituksen jälkeisestä uudelleenpiirrosta.
12. Testaa peruutus piirtämällä toinen alue ja valitsemalla **Peruuta kohde**.
   Keskeneräisen alueen tulee poistua, mutta aiemmin tallennetun jäädä kartalle.
13. Valitse vaihe 1 eli **Vastaajan tiedot**. Tarkista tiedot, muokkaa niitä ja
   tallenna. Muutosten tulee päivittyä kaikkiin jo luotuihin kohteisiin.
   Peruuttaminen sulkee ikkunan tallentamatta lomakkeeseen tehtyjä muutoksia.
14. Vaiheen 3 **Lähetä vastaus ArcGIS Onlineen** tekee oikean tallennuksen
   julkiselle Hosted Feature Layer View -tasolle. Käytä painiketta vain, kun
   haluat lisätä kyseisen vastauskerran kohteet palveluun. Onnistuneen
   lähetyksen jälkeen avautuu **Kiitos vastauksestasi** -ikkuna, jossa
   **Sulje kysely** sulkee ilmoituksen. Lähetyksen jälkeen kaikki kolme vaihetta
   merkitään tehdyiksi passiivisina tilariveinä ja kyselyn toimintopainikkeet
   piilotetaan. Vastaajan tietoja voi muokata vaiheessa 2, mutta lähetyksen
   jälkeen vaiheet eivät ole enää painikkeita. Tilaviesti kertoo vahvistetusti
   lähetettyjen kohteiden määrän suhteessa yritettyjen määrään.

Yläreunan vaiheistus näyttää kaikki kolme vaihetta. Vaiheet 2 ja 3 ovat
lukittuina, kunnes edellinen vaihe on suoritettu. Vaihe 3,
**Vastauksen lähetys**, avautuu ensimmäisen kohteen tallennuksen jälkeen.
Onnistuneen lähetyksen jälkeen kaikki vaiheet näkyvät suoritettuina.
Lähetys käyttää ArcGIS Maps SDK:n `FeatureLayer.applyEdits()`-menetelmää
`addFeatures`-toiminnolla. Sovellus lataa palvelusta tason skeeman tarkistusta
varten, mutta ei hae tai lue palveluun tallennettuja kohteita.

Onnistuneet kohteet merkitään lähetetyiksi eikä niitä lähetetä uudelleen.
Jos lähetys epäonnistuu sen jälkeen, kun lisäyspyyntö on lähetetty, sovellus
estää saman vastauskerran uuden lähetyksen kaksoiskohteiden välttämiseksi.
Tarkista tällaisessa tilanteessa ensin tason tila. Paikallinen vastaus säilyy
sivulla, mutta tyhjentyy sivun päivityksessä.

Vastaajan ja kohteen lomakepainikkeet eivät aktivoidu ennen pakollisten tietojen
täyttämistä. Hankkeen nimi ja kuvaus on rajattu 256 merkkiin.

Sovelluksen muistissa olevia tietoja voi tarkistaa selaimen kehittäjätyökaluissa:
avaa `src/app.js`, aseta katkaisukohta kohteen tallennuksen `appState.features.push`
-riville ja tarkastele debuggerin paikallisia muuttujia. Katkaisukohdassa
`appState` sisältää vastaajan tiedot, vastauksen UUID:n ja kohdelistan.
Tarkastele `attributes`- ja `activeDraft.geometry`-arvoja sekä suorita rivi,
jotta kohde lisätään listaan. Jokaisella kohteella on oma tunniste,
ominaisuustiedot ja ArcGIS Polygon -geometria. Geometria näkyy myös kartalla.
Tiedot ovat vain sivun muistissa ja katoavat sivua päivitettäessä.

## ArcGIS Maps SDK

Sovellus käyttää ArcGIS Maps SDK for JavaScript -kirjastoa Esrin CDN:stä
versiolla 5.1. Kartta käyttää paikallista GraphicsLayer-tasoa ja
SketchViewModelia polygonin digitointiin. Geometria pidetään testipalvelun kanssa
yhteensopivassa Web Mercator -koordinaattijärjestelmässä (WKID 3857).
Polygonien pinta-ala lasketaan geodeettisella pinta-alaoperaattorilla ja
esitetään neliökilometreinä; tämä huomioi Web Mercator -koordinaattijärjestelmän
mittakaavavääristymän. ArcGIS Online -tason osoite määritellään
kyselykohtaisen JSON-asetuksen `featureLayerUrl`-arvossa.

Lisätietoja: [ArcGIS Maps SDK for JavaScript: Get started](https://developers.arcgis.com/javascript/latest/get-started/)
