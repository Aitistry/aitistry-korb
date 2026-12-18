/**
 * Eingebauter Artikelkatalog: was es im deutschen Supermarkt typischerweise gibt,
 * jeweils mit fester Abteilung. Grundlage für Vorschläge und Kategorie-Erkennung.
 * Format: Abteilung → Namen, getrennt durch "|".
 */
const RAW: Record<string, string> = {
  obst_gemuese: `
Äpfel|Bananen|Birnen|Orangen|Mandarinen|Clementinen|Zitronen|Limetten|Grapefruit|Trauben|Weintrauben|Erdbeeren|Himbeeren|
Heidelbeeren|Blaubeeren|Brombeeren|Johannisbeeren|Stachelbeeren|Kirschen|Pflaumen|Zwetschgen|Aprikosen|Pfirsiche|Nektarinen|
Kiwi|Mango|Ananas|Papaya|Maracuja|Granatapfel|Feigen|Datteln|Kaki|Litschi|Melone|Wassermelone|Honigmelone|Cantaloupe-Melone|
Avocado|Kokosnuss|Rhabarber|Physalis|Cranberries|Quitten|Tomaten|Cherrytomaten|Rispentomaten|Strauchtomaten|Fleischtomaten|
Gurke|Salatgurke|Minigurken|Paprika|Paprika rot|Paprika gelb|Paprika grün|Spitzpaprika|Chili|Peperoni|Jalapeños|Zucchini|
Aubergine|Karotten|Möhren|Bundmöhren|Kartoffeln|Festkochende Kartoffeln|Mehligkochende Kartoffeln|Drillinge|Süßkartoffeln|
Zwiebeln|Rote Zwiebeln|Gemüsezwiebel|Schalotten|Frühlingszwiebeln|Lauchzwiebeln|Knoblauch|Lauch|Porree|Ingwer|Kurkuma frisch|
Kopfsalat|Eisbergsalat|Feldsalat|Rucola|Romanasalat|Lollo Rosso|Endiviensalat|Radicchio|Chicorée|Salatmix|Babyspinat|
Blattspinat|Mangold|Grünkohl|Brokkoli|Blumenkohl|Romanesco|Rosenkohl|Weißkohl|Rotkohl|Spitzkohl|Wirsing|Chinakohl|Pak Choi|
Kohlrabi|Knollensellerie|Staudensellerie|Fenchel|Rote Bete|Pastinaken|Petersilienwurzel|Steckrüben|Radieschen|Rettich|
Meerrettich|Spargel|Grüner Spargel|Weißer Spargel|Zuckerschoten|Grüne Bohnen|Erbsen frisch|Maiskolben|Champignons|
Braune Champignons|Kräuterseitlinge|Pfifferlinge|Austernpilze|Shiitake|Kürbis|Hokkaido-Kürbis|Butternut-Kürbis|Okra|
Topinambur|Schwarzwurzeln|Sprossen|Kresse|Petersilie|Glatte Petersilie|Basilikum|Schnittlauch|Dill|Koriander|Minze|
Rosmarin|Thymian|Salbei|Oregano frisch|Zitronengras|Kräutertopf|Obst|Gemüse|Suppengrün|Bio-Bananen|Bio-Äpfel`,

  backwaren: `
Brot|Vollkornbrot|Mischbrot|Roggenbrot|Dinkelbrot|Sauerteigbrot|Bauernbrot|Weißbrot|Graubrot|Körnerbrot|Toastbrot|
Vollkorntoast|Sandwichtoast|Brötchen|Aufbackbrötchen|Vollkornbrötchen|Laugenbrötchen|Laugenstangen|Brezeln|Croissants|
Baguette|Ciabatta|Fladenbrot|Pita|Naan|Wraps|Tortillas|Burger-Buns|Hot-Dog-Brötchen|Knäckebrot|Zwieback|Pumpernickel|
Brioche|Hefezopf|Milchbrötchen|Rosinenbrötchen|Kuchen|Marmorkuchen|Rührkuchen|Obstkuchen|Käsekuchen|Donuts|Berliner|
Muffins|Waffeln|Pfannkuchen|Crêpes|Tortenboden|Blätterteig-Gebäck|Croutons|Paniermehl|Semmelbrösel|Reiswaffeln|Maiswaffeln|
Bagels|English Muffins|Panini|Focaccia|Grissini|Lebkuchen|Stollen`,

  fleisch_fisch: `
Hackfleisch|Rinderhack|Gemischtes Hack|Schweinehack|Hähnchenbrust|Hähnchenschenkel|Hähnchenflügel|Hähnchenkeulen|
Ganzes Hähnchen|Hähnchengeschnetzeltes|Putenbrust|Putenschnitzel|Putengeschnetzeltes|Schweineschnitzel|Schnitzel|
Schweinefilet|Schweinenacken|Schweinebauch|Kotelett|Gulasch|Rindergulasch|Rinderhüftsteak|Steak|Rumpsteak|Entrecôte|
Roastbeef|Rinderbraten|Schweinebraten|Rouladen|Lammkoteletts|Lammfilet|Kalbsschnitzel|Entenbrust|Leberkäse|
Bratwurst|Rostbratwürstchen|Grillwürstchen|Cevapcici|Frikadellen|Fleischpflanzerl|Mett|Spareribs|Grillfleisch|
Marinierte Nackensteaks|Lachs|Lachsfilet|Räucherlachs|Graved Lachs|Forelle|Räucherforelle|Kabeljau|Seelachs|Rotbarsch|
Pangasius|Zander|Dorade|Wolfsbarsch|Thunfischsteak|Garnelen|Shrimps|Krabben|Muscheln|Miesmuscheln|Tintenfisch|Calamari|
Hering|Matjes|Bismarckhering|Makrele|Räuchermakrele|Sardinen frisch|Fisch|Fleisch|Hähnchen|Pute|Rindfleisch|Schweinefleisch`,

  kuehlregal: `
Milch|Vollmilch|Fettarme Milch|H-Milch|Laktosefreie Milch|Frischmilch|Butter|Süßrahmbutter|Kräuterbutter|Margarine|
Streichfett|Sahne|Schlagsahne|Kochsahne|Saure Sahne|Schmand|Crème fraîche|Crème double|Joghurt|Naturjoghurt|
Griechischer Joghurt|Fruchtjoghurt|Erdbeerjoghurt|Vanillejoghurt|Joghurtdrink|Skyr|Quark|Magerquark|Speisequark|
Kräuterquark|Frischkäse|Kräuterfrischkäse|Hüttenkäse|Körniger Frischkäse|Mascarpone|Ricotta|Mozzarella|Büffelmozzarella|
Burrata|Feta|Schafskäse|Hirtenkäse|Halloumi|Grillkäse|Käse|Gouda|Edamer|Emmentaler|Bergkäse|Butterkäse|Tilsiter|
Leerdammer|Cheddar|Parmesan|Grana Padano|Pecorino|Camembert|Brie|Ziegenkäse|Gorgonzola|Blauschimmelkäse|Raclettekäse|
Reibekäse|Geriebener Käse|Pizzakäse|Scheibenkäse|Käsescheiben|Schmelzkäse|Babybel|Eier|Bio-Eier|Freilandeier|Wachteleier|
Pudding|Schokopudding|Vanillepudding|Milchreis|Grießpudding|Götterspeise|Desserts|Buttermilch|Kefir|Dickmilch|Ayran|
Kaffeesahne|Kondensmilch|Milchkaffee|Eiskaffee|Latte Macchiato|Wurst|Aufschnitt|Salami|Schinken|Kochschinken|
Schwarzwälder Schinken|Serranoschinken|Parmaschinken|Putenbrustaufschnitt|Lyoner|Fleischwurst|Bierschinken|Mortadella|
Leberwurst|Teewurst|Mettwurst|Cabanossi|Wiener Würstchen|Würstchen|Weißwürste|Frankfurter|Speck|Bacon|Schinkenwürfel|
Speckwürfel|Pancetta|Chorizo|Tofu|Räuchertofu|Seitan|Tempeh|Veganer Aufschnitt|Vegane Würstchen|Veggie-Burger|
Hummus|Guacamole|Tzatziki|Kräuterdip|Pesto|Pesto rosso|Frischer Pizzateig|Pizzateig|Blätterteig|Quiche-Teig|Mürbeteig|
Strudelteig|Hefe|Frische Hefe|Gnocchi|Frische Nudeln|Tortellini|Ravioli|Maultaschen|Spätzle|Schupfnudeln|
Kartoffelpuffer|Fertigsalat|Nudelsalat|Kartoffelsalat|Krautsalat|Fleischsalat|Eiersalat|Heringssalat|Sushi|Smoothie|
Frischer Orangensaft|Hafer-Drink gekühlt|Sojajoghurt|Veganer Joghurt|Vegane Butter`,

  tiefkuehl: `
TK-Pizza|Tiefkühlpizza|Pizza|Flammkuchen|Pommes|Pommes frites|Kroketten|Kartoffelecken|Rösti|Fischstäbchen|Backfisch|
Schlemmerfilet|Tiefkühlgemüse|TK-Spinat|Rahmspinat|TK-Erbsen|TK-Brokkoli|Buttergemüse|Kaisergemüse|Leipziger Allerlei|
Pfannengemüse|Wokgemüse|TK-Kräuter|TK-Beeren|TK-Himbeeren|Beerenmischung|Eis|Speiseeis|Vanilleeis|Schokoladeneis|Eis am Stiel|
Magnum|Eiswürfel|Crushed Ice|Lasagne|Tiefkühllasagne|Frühlingsrollen|Chicken Nuggets|Hähnchen-Nuggets|Cordon bleu|
Burger-Patties|Tiefkühlbrötchen|Baguette zum Aufbacken|Blätterteig TK|Tiefkühltorte|Schwarzwälder Kirschtorte|
Germknödel|Kaiserschmarrn|Pfannengericht|Fertiggericht TK|Tiefkühlgarnelen|TK-Lachs|Edamame|Gyoza|Dumplings|Pierogi|
Mini-Frühlingsrollen|Gemüsebratlinge|Falafel TK|Tiefkühlobst|Mango TK|Smoothie-Mix TK`,

  vorrat: `
Nudeln|Spaghetti|Penne|Fusilli|Farfalle|Tagliatelle|Rigatoni|Makkaroni|Lasagneplatten|Vollkornnudeln|Glutenfreie Nudeln|
Suppennudeln|Eiernudeln|Glasnudeln|Reisnudeln|Mie-Nudeln|Ramen|Instantnudeln|Reis|Basmatireis|Jasminreis|Langkornreis|
Risottoreis|Milchreis trocken|Naturreis|Wildreis|Sushireis|Couscous|Bulgur|Quinoa|Hirse|Polenta|Graupen|Linsen|Rote Linsen|
Belugalinsen|Kichererbsen|Kidneybohnen|Weiße Bohnen|Schwarze Bohnen|Baked Beans|Mais|Maisdose|Erbsen und Möhren|
Gewürzgurken|Essiggurken|Cornichons|Oliven|Kapern|Getrocknete Tomaten|Silberzwiebeln|Rotkohl Glas|Sauerkraut|
Rote Bete Glas|Sellerie Glas|Champignons Dose|Ananas Dose|Pfirsiche Dose|Mandarinen Dose|Apfelmus|Kompott|
Gehackte Tomaten|Passierte Tomaten|Tomatenmark|Pizzatomaten|Tomatensoße|Pastasoße|Bolognese-Soße|Pesto Glas|
Thunfisch|Thunfisch in Öl|Sardinen|Ölsardinen|Makrelenfilets|Hering in Tomatensoße|Lachs Dose|Corned Beef|
Würstchen im Glas|Ravioli Dose|Eintopf|Erbseneintopf|Linseneintopf|Gulaschsuppe|Suppe|Tütensuppe|Brühe|Gemüsebrühe|
Hühnerbrühe|Rinderbrühe|Fond|Brühwürfel|Soßenbinder|Bratensoße|Hollandaise|Mehl|Weizenmehl|Dinkelmehl|Vollkornmehl|
Roggenmehl|Speisestärke|Maisstärke|Zucker|Puderzucker|Brauner Zucker|Rohrzucker|Gelierzucker|Vanillezucker|
Vanillinzucker|Backpulver|Natron|Trockenhefe|Kakaopulver|Backkakao|Kuvertüre|Schokodrops|Zartbitterschokolade zum Backen|
Mandeln gemahlen|Haselnüsse gemahlen|Kokosraspeln|Rosinen|Zuckerstreusel|Lebensmittelfarbe|Gelatine|Agar-Agar|
Puddingpulver|Backmischung|Kuchenglasur|Tortenguss|Salz|Meersalz|Jodsalz|Pfeffer|Schwarzer Pfeffer|Paprikapulver|
Paprika edelsüß|Paprika rosenscharf|Curry|Currypulver|Kurkuma|Kreuzkümmel|Kümmel|Zimt|Muskatnuss|Oregano|Basilikum getrocknet|
Thymian getrocknet|Rosmarin getrocknet|Italienische Kräuter|Kräuter der Provence|Chiliflocken|Cayennepfeffer|Knoblauchpulver|
Zwiebelpulver|Lorbeerblätter|Nelken|Gewürze|Gyros-Gewürz|Grillgewürz|Fondor|Maggi|Würzmischung|Fix-Tüte|Öl|Olivenöl|
Sonnenblumenöl|Rapsöl|Kokosöl|Sesamöl|Leinöl|Bratöl|Essig|Balsamico|Apfelessig|Weißweinessig|Senf|Mittelscharfer Senf|
Süßer Senf|Dijon-Senf|Ketchup|Curryketchup|Mayonnaise|Mayo|Remoulade|Salatcreme|Grillsoße|BBQ-Soße|Barbecuesoße|Sojasoße|
Teriyaki-Soße|Sweet-Chili-Soße|Tabasco|Sriracha|Worcestersoße|Salatdressing|Senf-Dill-Soße|Kokosmilch|Currypaste|
Marmelade|Konfitüre|Erdbeermarmelade|Aprikosenmarmelade|Gelee|Honig|Ahornsirup|Agavendicksaft|Zuckerrübensirup|Nutella|
Nuss-Nougat-Creme|Erdnussbutter|Mandelmus|Schokocreme|Brotaufstrich|Veganer Aufstrich|Müsli|Knuspermüsli|Haferflocken|
Zarte Haferflocken|Kernige Haferflocken|Cornflakes|Cerealien|Granola|Porridge|Chiasamen|Leinsamen|Sonnenblumenkerne|
Kürbiskerne|Pinienkerne|Sesam|Walnüsse|Haselnüsse|Mandeln|Cashewkerne|Studentenfutter|Trockenobst|Getrocknete Aprikosen|
Kaffee|Kaffeebohnen|Gemahlener Kaffee|Kaffeepads|Kaffeekapseln|Instantkaffee|Espresso|Tee|Schwarztee|Grüner Tee|
Früchtetee|Kräutertee|Pfefferminztee|Kamillentee|Rooibos|Eistee-Pulver|Kakao|Trinkschokolade|Kaba|Milchpulver|
Babynahrung|Babybrei|Gläschen|Kartoffelpüree|Knödel|Semmelknödel|Kartoffelknödel|Fertiggerichte|Instant-Kartoffelbrei`,

  suesses: `
Schokolade|Milchschokolade|Zartbitterschokolade|Weiße Schokolade|Nussschokolade|Ritter Sport|Schokoriegel|Müsliriegel|
Proteinriegel|Pralinen|Schokoküsse|Gummibärchen|Fruchtgummi|Lakritz|Bonbons|Kaugummi|Lutscher|Marshmallows|Kekse|
Butterkekse|Schokokekse|Cookies|Leibniz|Doppelkekse|Waffelröllchen|Löffelbiskuits|Spekulatius|Dominosteine|Chips|
Kartoffelchips|Paprikachips|Tortilla-Chips|Nachos|Salzstangen|Snack-Brezeln|Flips|Erdnussflips|Popcorn|Erdnüsse|
Gesalzene Erdnüsse|Cracker|Salzcracker|Nüsse|Pistazien|Nussmischung|Trockenfrüchte-Mix|Reiscracker|Gemüsechips|
Süßigkeiten|Snacks|Schokolinsen|M&Ms|Kinderschokolade|Überraschungsei|Schokoladenosterhase|Schokoladenweihnachtsmann|
Adventskalender|Bonbonmischung|Hustenbonbons|Traubenzucker`,

  getraenke: `
Wasser|Mineralwasser|Sprudelwasser|Stilles Wasser|Medium-Wasser|Heilwasser|Apfelschorle|Saftschorle|Saft|Apfelsaft|
Orangensaft|Multivitaminsaft|Traubensaft|Kirschsaft|Johannisbeersaft|Tomatensaft|Ananassaft|Maracujasaft|Nektar|
Cola|Cola Zero|Fanta|Sprite|Spezi|Limonade|Limo|Zitronenlimonade|Ginger Ale|Tonic Water|Bitter Lemon|
Eistee|Pfirsich-Eistee|Mate|Club-Mate|Energydrink|Red Bull|Sportgetränk|Isotonisches Getränk|Malzbier|Bier|Pils|Helles|
Weißbier|Weizenbier|Radler|Alkoholfreies Bier|Alkoholfreies Weizen|Craft Beer|Kasten Bier|Wein|Rotwein|Weißwein|Roséwein|
Glühwein|Sekt|Prosecco|Champagner|Hugo|Aperol|Martini|Wodka|Gin|Rum|Whisky|Likör|Eierlikör|Korn|Schnaps|Jägermeister|
Hafermilch|Haferdrink|Sojamilch|Sojadrink|Mandelmilch|Mandeldrink|Reisdrink|Kokosdrink|Barista-Hafermilch|Sirup|
Getränkesirup|Holunderblütensirup|Getränke|Kombucha|Kokoswasser`,

  haushalt: `
Klopapier|Toilettenpapier|Feuchtes Toilettenpapier|Küchenrolle|Küchenpapier|Taschentücher|Kosmetiktücher|Servietten|
Spülmittel|Spüli|Spülmaschinentabs|Spülmaschinensalz|Klarspüler|Maschinenreiniger|Waschmittel|Flüssigwaschmittel|
Colorwaschmittel|Vollwaschmittel|Feinwaschmittel|Waschpulver|Waschmittelpods|Weichspüler|Fleckentferner|Gallseife|
Entkalker|Allzweckreiniger|Badreiniger|Glasreiniger|WC-Reiniger|WC-Steine|Küchenreiniger|Backofenreiniger|Fettlöser|
Desinfektionsmittel|Essigreiniger|Zitronensäure|Bodenreiniger|Möbelpolitur|Putzmittel|Schwämme|Spülschwamm|Putzlappen|
Mikrofasertücher|Spültücher|Gummihandschuhe|Müllbeutel|Mülltüten|Biomüllbeutel|Gelbe Säcke|Alufolie|Frischhaltefolie|
Backpapier|Gefrierbeutel|Zipbeutel|Brotdose|Butterbrotpapier|Muffinförmchen|Kerzen|Teelichter|Streichhölzer|Feuerzeug|
Grillanzünder|Grillkohle|Batterien|AA-Batterien|AAA-Batterien|Glühbirne|LED-Lampe|Sicherungen|Klebeband|Tesafilm|
Pappteller|Pappbecher|Strohhalme|Partyservietten|Luftballons|Geschenkpapier|Insektenspray|Mottenschutz|Duftkerze|
Raumspray|Lufterfrischer|Shampoo|Spülung|Haarkur|Haargel|Haarspray|Haarwachs|Trockenshampoo|Duschgel|Badezusatz|
Seife|Flüssigseife|Handseife|Nachfüllseife|Bodylotion|Handcreme|Gesichtscreme|Nachtcreme|Creme|Nivea|Lippenpflege|
Labello|Sonnencreme|After-Sun|Deo|Deodorant|Deoroller|Parfüm|Zahnpasta|Zahncreme|Zahnbürste|Elektrische Zahnbürstenköpfe|
Zahnseide|Mundspülung|Interdentalbürsten|Rasierer|Rasierklingen|Rasierschaum|Rasiergel|Aftershave|Wattepads|
Wattestäbchen|Abschminktücher|Make-up-Entferner|Gesichtswasser|Nagellackentferner|Binden|Slipeinlagen|Tampons|
Menstruationstassen|Kondome|Windeln|Feuchttücher|Babyfeuchttücher|Babyöl|Wundschutzcreme|Pflaster|Verbandszeug|
Schmerztabletten|Ibuprofen|Paracetamol|Nasenspray|Halstabletten|Vitamine|Vitamin D|Magnesium|Fieberthermometer|
Katzenfutter|Nassfutter Katze|Trockenfutter Katze|Katzenstreu|Katzensnacks|Hundefutter|Trockenfutter Hund|Hundesnacks|
Kauknochen|Hundekotbeutel|Vogelfutter|Fischfutter|Nagerfutter|Kleintierstreu|Tierfutter`,

  sonstiges: `
Blumen|Blumenstrauß|Topfpflanze|Blumenerde|Dünger|Zeitung|Zeitschrift|Briefmarken|Geschenk|Geburtstagskarte|Glückwunschkarte|
Pfandflaschen|Einkaufstasche|Tragetasche|Gutscheinkarte|Zigaretten|Tabak|Lotto`,
};

export interface CatalogItem {
  name: string;
  category: string;
  /** Position im Katalog – je kleiner, desto gebräuchlicher (Reihenfolge in der Liste) */
  rank: number;
}

let cache: CatalogItem[] | null = null;

export function builtinCatalog(): CatalogItem[] {
  if (cache) return cache;
  const out: CatalogItem[] = [];
  const seen = new Set<string>();
  for (const [category, raw] of Object.entries(RAW)) {
    let i = 0;
    for (const part of raw.split("|")) {
      const name = part.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, category, rank: i++ });
    }
  }
  cache = out;
  return out;
}
