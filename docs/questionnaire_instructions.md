# Kyselypohjien muokkaus, täyttäminen ja testaus

Tämä dokumentti kuvaa kyselyasetusten muokkaamisen, paikallisen käytön sekä
kyselyn täyttämisen ja testaamisen. Julkaisemisen ja GitHub Actions -työnkulkujen
ohjeet ovat projektin [README.md](../README.md)-tiedostossa.

## Kyselytunniste ja asetustiedosto

Sovellus lukee URL-parametrin `id` perusteella tiedoston
`questionnaires/<id>.json`. Esimerkiksi `?id=demo-kysely` lataa
`questionnaires/demo-kysely.json`. URL-osoitteessa pitää olla täsmälleen yksi
`id`-parametri. Tunnisteessa saa käyttää pieniä ASCII-kirjaimia, numeroita ja
väliviivoja; tunnisteen pitää alkaa ja päättyä kirjaimeen tai numeroon.
Oletuskyselyä ei ole.

Kyselypohjan ylimmän tason `id`-arvon, tiedostonimen ilman `.json`-päätettä,
URL-parametrin ja GitHubin `QUESTIONNAIRE_REGISTRY_JSON`-muuttujan avaimen
pitää olla samat. Sovellus tarkistaa, että URL-parametri vastaa ladatun
asetuksen `id`-arvoa.

Kun sovelluksen osoite on `localhost`, `127.0.0.1` tai `::1`, sovellus käyttää
ensisijaisesti vastaavaa `questionnaires/<id>.local.json`-tiedostoa, jos se on
olemassa. Luo esimerkiksi `questionnaires/demo-kysely.local.json` kopioimalla
kyselypohja ja asettamalla siihen `"id": "demo-kysely"` sekä paikallinen
ArcGIS-tason URL. `.local.json`-tiedostot ovat gitignoressa, eikä niitä tule
lisätä versionhallintaan. Muilla osoitteilla paikallista asetusta ei haeta.

Julkaistavan kyselyn ArcGIS-tason URL ja aktiivisuustila asetetaan GitHubin
`QUESTIONNAIRE_REGISTRY_JSON`-muuttujassa. Kyselypohjaan ei lisätä
tallennustason URLia. Taustatasojen URLit määritellään kyselypohjan
`map.backgroundLayers`-määrityksissä.

ArcGIS-tason URL ei ole salaisuus: selain tarvitsee sen palveluun yhdistämiseksi,
ja URL päätyy julkaistuun JSONiin. Älä lisää muuttujaan tai kyselyn JSON-pohjaan
tunnuksia, tokeneita tai muita salaisuuksia.

## Kyselyasetusten rakenne

Lomakkeet, pakollisten kenttien tarkistus, kohteiden taulukko, muokkausnäkymä ja
ArcGIS-lähetyksen ominaisuustiedot muodostetaan samoista
kenttämäärityksistä.

- `id` on kyselyn yksilöllinen tunniste. Sen pitää vastata tiedoston nimeä ilman
  `.json`-päätettä ja muuttujassa olevaa avainta.
- `appTitle` ja `questionnaire.introduction` määrittävät otsikon ja esittelytekstin.
- `questionnaire.steps` määrittää työvaiheiden nimet. Valinnainen
  `questionnaire.networkOverview` lisää vaiheen 3 vastaustason lomakkeelle ja
  siirtää lähetyksen vaiheeseen 4.
- `questionnaire.respondent.fields` määrittää vastaajan kentät.
- `questionnaire.geometryType` valitsee `point`-, `polyline`- tai `polygon`-geometrian.
- `questionnaire.features.fields` määrittää digitoitavan kohteen ominaisuuskentät.
- `questionnaire.networkOverview.fields` määrittää vastauksen yleiset tiedot.
  Lomake avautuu vastaajatietojen tallentamisen jälkeen. Vastauksen voi täyttää
  ennen kohteiden digitointia tai sen jälkeen. Tallennetut arvot kopioidaan
  jokaisen kohteen ominaisuustietoihin samalla tavalla kuin vastaajan tiedot.
  Lomake valmistuu, kun jokin `satisfiesCompletion: true` -kenttä on valittu
  tai kaikki `text`-/`textarea`-kentät sisältävät tekstiä. Nämä kentätkin
  pitää luoda tallennustason skeemaan.
- Ampumaratakyselyssä yleistilan voi tallentaa joko rastittamalla
`ei_tietoa_nakemyksia`-valintaruudun tai täyttämällä molemmat avoimet
tekstikentät. Yksittäistä avointa kenttää ei hyväksytä vastaukseksi.
- Ampumaratakyselyn yleistilan kentät tallennustasolla:

  | Field name | Alias | AGOL-tyyppi | Null sallittu | Tallennettava arvo |
  | --- | --- | --- | --- | --- |
  | `ampumarataverkoston_ei_tietoa_nakemyksia` | Vastaajaorganisaatiolla ei ole tietoa tai näkemyksiä ampumarataverkoston kehittämissuunnitelmista tai -tarpeista. | Text (20) | Kyllä | `ei_tietoa_nakemyksia` tai tyhjä |
  | `ampumarataverkoston_kehittamistarpeet` | Onko vastaajan organisaation tiedossa alueensa ampumarataverkoston kehittämis- tai muutostarpeita? | Text (2000) | Kyllä | Vapaateksti tai tyhjä |
  | `ampumaratoihin_liittyvat_muut_tiedot` | Mahdolliset muut ampumaratoihin ja niiden alueidenkäytöllisiin kehittämisedellytyksiin liittyvät tiedot. | Text (2000) | Kyllä | Vapaateksti tai tyhjä |

  Ensimmäisen kentän coded value -domainiin voi asettaa arvon
  `ei_tietoa_nakemyksia` ja aliasarvon "Ei tietoa tai näkemyksiä". Tyhjille
  vastauksille ja molemmille tekstikentille ei määritetä oletusarvoa.
- Kentän `name` on myös ArcGIS Feature Layerin kentän nimi. Tuettuja kenttätyyppejä
  ovat `text`, `textarea`, `number`, `date`, `email`, `tel`, `select` ja
  `multiselect` ja `checkbox`. Valintakentälle määritellään `options`-lista,
  jossa `value` tallentuu ja `label` näytetään vastaajalle. Monivalinnan
  valitut arvot tallentuvat pilkuilla eroteltuna tekstinä; `checkbox` tallentaa
  valitun vaihtoehdon arvon tai tyhjän arvon.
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
  `wkid`-arvolla.
- `map.backgroundLayers` on lista GeoJSON-, ArcGIS Feature Layer- tai
  ArcGIS Tile Layer -taustatasoja. `type` on `geojson` (oletus), `feature` tai
  `tile`; `url` on GeoJSON-tiedostopolku tai ArcGIS-palvelutason REST-osoite.
  `title` määrittää Karttatasot-paneelissa näytettävän nimen. `source` määrittää
  näytettävän lähdetiedon. Valinnainen `license` lisää lisenssitekstin ja
  `licenseUrl` sen yhteyteen lisätietolinkin.
  GeoJSON- ja Feature Layer -tasolle määritetään geometriatyypiksi `point`,
  `polyline` tai `polygon`. AGOL Hosted Feature Layer -tasolle asetetaan
  `portalItemId`-arvoksi AGOL-itemin tunniste, jolloin käytössä on itemin
  Visualization-asetuksen visualisointi. Jos `portalItemId` puuttuu, käytetään
  palvelun REST-rajapinnan oletusvisualisointia. Visualisoinnin voi aina ohittaa
  kyselykohtaisesti lisäämällä `renderer`-määrityksen, jonka muoto on ArcGIS
  Maps SDK:n renderer-JSON.
  GeoJSON-taustatason piirrostyyli muodostetaan asetuksen väri- ja
  kokomäärityksistä. Tile Layer käyttää palvelun omaa karttakuvaa. Kullekin
  tasolle määritetään lisäksi oletusnäkyvyys.
- `active` ja `featureLayerUrl` asetetaan julkaisuun
  `QUESTIONNAIRE_REGISTRY_JSON`-muuttujasta. `featureLayerUrl` osoittaa
  tallennuskohteeseen. Kun `active` on `false`, sovellus näyttää kyselyn
  suljetuksi eikä tarjoa vastaustoimintoja. Tämä ei kuitenkaan estä suoria
  ArcGIS REST -pyyntöjä; tason muokkausoikeudet pitää poistaa erikseen.
- `systemFields` nimeää sovelluksen paikallisen kohdetunnisteen ja vastauksen
  tunnistekentän.

Esimerkki valintakentästä:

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

`questionnaires/demo-kysely.json` sisältää nykyisen PoC:n asetukset, kuten
`geometryType: "polygon"`, pakolliset vastaajan nimikentät, hankekentät,
tilavalikon vaihtoehdot sekä polygonin pinta-alan asetukset.

## Uuden kyselyn luominen

Uuden kyselyn lisääminen edellyttää JSON-pohjan lisäämistä versionhallintaan
sekä GitHubin rekisterimuuttujan päivittämistä:

1. Kopioi kyselyn nykyinen JSON-pohja nimellä
   `questionnaires/<uusi-tunniste>.json`.
2. Aseta pohjan ylimmän tason `id`-arvoksi sama tunniste, esimerkiksi
   `"id": "uusi-kysely"`. Tiedostonimen, `id`-arvon ja rekisteriavaimen on
   täsmättävä.
3. Lisää `QUESTIONNAIRE_REGISTRY_JSON`-muuttujaan kyseisen tunnisteen
   `featureLayerUrl` ja `active`-tila.
4. Muokkaa pohjan kenttiä ja muita asetuksia tarpeen mukaan. Uusi pohja ja sen
   rakenne lisätään koodimuutoksella, mutta GitHub-muuttujan pitäminen ajan
   tasalla on välttämätöntä: julkaisu epäonnistuu, jos pohjalle ei ole
   vastaavaa rekisterimerkintää tai rekisterissä on ylimääräinen tunniste.

Kenttien nimien pitää olla yksilöllisiä, ja tallennettavien kenttien pitää
löytyä Feature Layerin skeemasta. Muuta `systemFields` määritykseen sopivaksi
ennen kyselyn käyttöönottoa uudella palvelutasolla. Älä poista Hosted Feature
Layeria, jos tallennetut vastaukset tai niihin liittyvä ongelmatarkastus pitää
säilyttää.

## Tausta-aineistot

Sovellus hakee tausta-aineistot organisaation ArcGIS-ympäristössä isännöidyistä
aineistoista. Tausta-aineistojen näkyvyyttä voi hallita kartan
**Karttatasot**-paneelissa. Aineistojen alkuperä ja lisensointitiedot ovat
näkyvissä samaisessa paneelissa.

## Digitointiasetukset ja tarttuminen

Vastaajatietojen tallentamisen jälkeen **Digitointiasetukset**-painike avaa
tarttumisasetukset. Tarttuminen on oletuksena pois käytöstä, ja sen voi ottaa
käyttöön valintaruudusta. Käyttöönotossa omat digitoitavat kohteet valitaan
automaattisesti tarttumisen kohteeksi, mutta valinnan voi poistaa. Asetukset
vaikuttavat heti. Tarttumisen tarkkuus on kiinteä 5 pikseliä näytöllä; käyttäjä
ei voi muuttaa sitä. Kun tarttuminen on käytössä, se kohdistuu valituilla
tasoilla aina sekä verteksiin että reunaan (myös päätepisteisiin). SDK ei tarjoa
näille erillisiä valintoja.
Self-snappingin geometria-apulinjat eivät ole käytössä.

**Tarttumisen kohdekarttatasot**-listassa näkyvät omat digitoitavat kohteet ja
tarttumista tukevat kyselyn taustatasot. Piilotettu taustataso tulee
automaattisesti näkyviin, kun valitset sen tarttumisen kohteeksi. Jos poistat tason
tarttumiskohdevalinnan, taso jää näkyviin. Tasojen näkyvyyttä voi aina hallita
kartan **Karttatasot**-paneelista. Kun tarttuminen poistetaan käytöstä, kaikki
kohdetasojen valinnat tyhjentyvät.

## Paikallinen käynnistys

Sovellus ei tarvitse paketinhallintaa tai build-vaihetta. Tarvitset Python 3:n,
joka sisältää paikallisen HTTP-palvelimen.

1. Avaa projektikansio VS Codessa.
2. Avaa VS Coden terminaali projektikansion juureen.
3. Käynnistä palvelin:

   ```powershell
   py -m http.server 8000
   ```

   Jos `py`-komentoa ei löydy, kokeile `python -m http.server 8000`.
4. Avaa [http://localhost:8000/?id=demo-kysely](http://localhost:8000/?id=demo-kysely).
5. Pysäytä palvelin terminaalissa näppäinyhdistelmällä `Ctrl+C`.

Käynnistä palvelin projektikansion juuresta, jossa `index.html` sijaitsee.
Kyselyasetusten on oltava `questionnaires`-kansiossa. Käytä paikallista
HTTP-palvelinta `file://`-osoitteen sijaan, jotta selain voi ladata kyselyn
asetustiedoston. Kyselytunniste on pakollinen; ilman sitä sovellus näyttää
virheilmoituksen. ArcGIS Maps SDK ja kartan taustakartta ladataan Esrin
palveluista, joten selaimella täytyy olla internet-yhteys. Jos sovellus ei näytä
viimeisimpiä käyttöliittymämuutoksia, päivitä sivu pakotetusti näppäimillä
`Ctrl+F5`.

## Vastaajatietojen ja aluekohteen testaus

Kyselyä voi täyttää selaimessa tai vastaanottajan selaimessa. Vastaukset
tallentuvat linkitettyyn ArcGIS Hosted Feature Layeriin vasta lähetyksen jälkeen.

1. Käynnistä paikallinen palvelin yllä olevilla ohjeilla ja avaa sovellus.
2. Demo-kyselyssä varmista, että vaihe 1 on aktiivinen ja vaiheet 2 ja 3 ovat
   lukittuina. **Luo aluekohde**-painike ei näy ennen vastaajatietojen
   tallennusta. Ampumaratakyselyssä vaihe 3 näkyy aluksi lukittuna ja avautuu
   vasta vastaajatietojen tallentamisen jälkeen.
   Sovelluksen ohje- ja tilaviestit näkyvät otsakealueella vaihetietojen
   vieressä.
3. Avaa **Vastaajan tiedot** ja täytä nimi, yhteystieto sekä organisaatio.
   Siirtymispainike aktivoituu vasta kaikkien pakollisten tietojen täyttämisen jälkeen.
4. Valitse **Tallenna vastaajan tiedot**. Vaihe 2 avautuu, mutta digitointi ei
   ala automaattisesti. Tilaviesti ohjaa aloittamaan valitsemalla **Luo
   aluekohde** ja mainitsee **Digitointiohjeet**- ja
   **Digitointiasetukset**-painikkeet. Karttaa voi siirtää
   hiirellä vetämällä ja lähentää tai loitontaa +-painikkeilla tai hiiren
   rullalla. Piirrä alue vasemmalla hiiren painikkeella vähintään kolmella
   erillisellä pisteellä. Päätä piirto Enter-näppäimellä tai Sketchin muulla
   oletustoiminnolla.
5. Täytä hankkeen nimi ja tila. Kuvaus on vapaaehtoinen. Tallenna kohde.
6. Tarkista, että alue jää näkyviin kartalle, onnistumisilmoitus kertoo
   kohteiden määrän. Demo-kyselyn lähetysvaihe avautuu ensimmäisen kohteen
   tallennuksen jälkeen. Ampumaratakyselyssä vaiheen 3 yleistilatiedot voi
   täyttää ennen digitointia tai sen jälkeen, ja lähetysvaihe avautuu vasta kun
   yleistilatiedot on tallennettu ja vähintään yksi kohde on olemassa.
   **Luo aluekohde** mahdollistaa lisäpolygonien piirtämisen samoilla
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
9. Muokkaa polygonin muotoa rivin **Muokkaa geometriaa** -painikkeesta. Siirrä
   verteksiä vetämällä, lisää verteksi napsauttamalla katkoviivaa tai poista
   verteksi napsauttamalla sitä hiiren oikealla painikkeella. Geometrian
   muokkauksen aikana otsakkeen **Geometrian muokkausohjeet** -painikkeesta saa
   lisäohjeita. Aluetta voi myös siirtää. Valitse kartan **Tallenna geometria**
   tallentaaksesi tai **Peruuta** hylätäksesi muutoksen. Pinta-ala lasketaan
   uudelleen geometrian tallennuksen yhteydessä. Muutokset vaikuttavat vain
   sovelluksen muistissa olevaan vastaukseen ja sisältyvät ArcGIS Onlineen vasta,
   kun lähetät vastauksen vaiheessa 3.
10. Poista kohde rivin **Poista kohde** -painikkeesta. Kartalla näkyvä
    geometria poistuu ja taulukon kohdemäärä päivittyy. Jos poistat viimeisen
    kohteen, vastauslähetys lukittuu, kunnes luot uuden kohteen.
11. Avaa **Digitointiohjeet**-painike ja varmista, että ohjeessa kerrotaan
    taitepisteistä, Enterillä viimeistelystä, peruuttamisesta ja
    virheilmoituksen jälkeisestä uudelleenpiirrosta. Avaa myös
    **Digitointiasetukset**: tarkista, että oma digitointitaso näkyy aina ja
    että tausta-aineisto näkyy valittavana vain kartan **Karttatasot**-paneelissa
    näkyvänä ollessaan. Kytke taustataso näkyviin ja pois ja varmista, että
    tarttumiskohteiden lista päivittyy, piilotetun tason valinta säilyy
    uudelleen näyttämistä varten ja uusi näkyvä taso tulee valitsemattomana.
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
Onnistuneen lähetyksen jälkeen kaikki vaiheet näkyvät suoritettuina. Lähetys
käyttää ArcGIS Maps SDK:n `FeatureLayer.applyEdits()`-menetelmää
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
mittakaavavääristymän.

Lisätietoja: [ArcGIS Maps SDK for JavaScript: Get started](https://developers.arcgis.com/javascript/latest/get-started/)
