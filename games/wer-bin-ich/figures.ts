export type Triple = [de: string, en: string, tr: string];

/** Fertige Fragen. Das Stichwort sagt, bei welchen Figuren die Antwort „Ja“ ist; so können auch Bots fragen und antworten. */
export const QUESTIONS = [
  { tag: 'mensch', text: 'Habe ich wirklich gelebt?' },
  { tag: 'sage', text: 'Komme ich aus einem Märchen oder einer Sage?' },
  { tag: 'tier', text: 'Bin ich ein Tier?' },
  { tag: 'beruf', text: 'Bin ich ein Beruf?' },
  { tag: 'frau', text: 'Bin ich eine Frau oder ein Mädchen?' },
  { tag: 'musik', text: 'Habe ich mit Musik zu tun?' },
  { tag: 'wissen', text: 'Habe ich mit Wissenschaft zu tun?' },
  { tag: 'kunst', text: 'Male, baue oder schreibe ich?' },
  { tag: 'krone', text: 'Herrsche ich über ein Reich?' },
  { tag: 'antike', text: 'Bin ich über 1000 Jahre alt?' },
  { tag: 'at', text: 'Habe ich mit Österreich zu tun?' },
  { tag: 'tuerkei', text: 'Habe ich mit der Türkei zu tun?' },
  { tag: 'reise', text: 'Reise ich viel?' },
  { tag: 'zauber', text: 'Kann ich zaubern?' },
  { tag: 'fliegen', text: 'Kann ich fliegen?' },
  { tag: 'gefahr', text: 'Sollte man sich vor mir fürchten?' },
  { tag: 'wasser', text: 'Bin ich gern im Wasser?' },
  { tag: 'gross', text: 'Bin ich größer als ein Mensch?' },
  { tag: 'fell', text: 'Habe ich ein Fell?' },
  { tag: 'hof', text: 'Lebe ich bei Menschen, im Haus oder am Hof?' },
  { tag: 'essen', text: 'Habe ich mit Essen zu tun?' },
] as const;

/** Vorschläge: Historische Personen, Märchen und Sagen, Tiere, Berufe. Hier ergänzen. */
export const FIGURES: { name: Triple; tags: string[] }[] = ([
  [['Mozart', 'Mozart', 'Mozart'], 'mensch musik at reise'], [['Beethoven', 'Beethoven', 'Beethoven'], 'mensch musik at'], [['Johann Strauss', 'Johann Strauss', 'Johann Strauss'], 'mensch musik at'],
  [['Kaiserin Sisi', 'Empress Sisi', 'İmparatoriçe Sisi'], 'mensch frau krone at reise'], [['Maria Theresia', 'Maria Theresa', 'Maria Theresia'], 'mensch frau krone at'], [['Gustav Klimt', 'Gustav Klimt', 'Gustav Klimt'], 'mensch kunst at'],
  [['Sigmund Freud', 'Sigmund Freud', 'Sigmund Freud'], 'mensch wissen kunst at'], [['Sultan Süleyman', 'Sultan Suleiman', 'Kanuni Sultan Süleyman'], 'mensch krone tuerkei gefahr'], [['Mimar Sinan', 'Mimar Sinan', 'Mimar Sinan'], 'mensch kunst tuerkei'],
  [['Evliya Çelebi', 'Evliya Çelebi', 'Evliya Çelebi'], 'mensch kunst tuerkei reise'], [['Kleopatra', 'Cleopatra', 'Kleopatra'], 'mensch frau krone antike'], [['Julius Cäsar', 'Julius Caesar', 'Jül Sezar'], 'mensch krone antike gefahr reise'],
  [['Sokrates', 'Socrates', 'Sokrates'], 'mensch wissen antike'], [['Napoleon', 'Napoleon', 'Napolyon'], 'mensch krone gefahr reise'], [['Albert Einstein', 'Albert Einstein', 'Albert Einstein'], 'mensch wissen'],
  [['Marie Curie', 'Marie Curie', 'Marie Curie'], 'mensch frau wissen'], [['Leonardo da Vinci', 'Leonardo da Vinci', 'Leonardo da Vinci'], 'mensch kunst wissen'], [['William Shakespeare', 'William Shakespeare', 'William Shakespeare'], 'mensch kunst'],
  [['Vincent van Gogh', 'Vincent van Gogh', 'Vincent van Gogh'], 'mensch kunst'], [['Christoph Kolumbus', 'Christopher Columbus', 'Kristof Kolomb'], 'mensch reise'], [['Jeanne d’Arc', 'Joan of Arc', 'Jan Dark'], 'mensch frau gefahr'],

  [['Rotkäppchen', 'Little Red Riding Hood', 'Kırmızı Başlıklı Kız'], 'sage frau essen'], [['Schneewittchen', 'Snow White', 'Pamuk Prenses'], 'sage frau'], [['Aschenputtel', 'Cinderella', 'Külkedisi'], 'sage frau hof'],
  [['Rapunzel', 'Rapunzel', 'Rapunzel'], 'sage frau'], [['Rumpelstilzchen', 'Rumpelstiltskin', 'Rumpelstiltskin'], 'sage zauber'], [['Froschkönig', 'Frog Prince', 'Kurbağa Prens'], 'sage tier krone wasser'],
  [['Der böse Wolf', 'Big Bad Wolf', 'Kötü Kurt'], 'sage tier gefahr fell'], [['Gestiefelter Kater', 'Puss in Boots', 'Çizmeli Kedi'], 'sage tier fell hof reise'], [['Graf Dracula', 'Count Dracula', 'Kont Drakula'], 'sage gefahr fliegen krone'],
  [['Robin Hood', 'Robin Hood', 'Robin Hood'], 'sage'], [['Zeus', 'Zeus', 'Zeus'], 'sage krone antike zauber gefahr'], [['Medusa', 'Medusa', 'Medusa'], 'sage frau antike gefahr zauber'],
  [['Aladin', 'Aladdin', 'Alaaddin'], 'sage fliegen'], [['Flaschengeist', 'Genie', 'Lamba cini'], 'sage zauber fliegen gross'], [['Krampus', 'Krampus', 'Krampus'], 'sage at gefahr fell'],
  [['Weihnachtsmann', 'Santa Claus', 'Noel Baba'], 'sage reise fliegen zauber'], [['Osterhase', 'Easter Bunny', 'Paskalya Tavşanı'], 'sage tier fell essen'], [['Hexe', 'Witch', 'Cadı'], 'sage frau zauber fliegen gefahr'],
  [['Drache', 'Dragon', 'Ejderha'], 'sage tier fliegen gefahr gross'], [['Einhorn', 'Unicorn', 'Tek boynuzlu at'], 'sage tier zauber fell gross'], [['Meerjungfrau', 'Mermaid', 'Deniz kızı'], 'sage frau wasser'],
  [['Nasreddin Hodscha', 'Nasreddin Hodja', 'Nasreddin Hoca'], 'sage tuerkei reise'], [['Keloğlan', 'Keloğlan', 'Keloğlan'], 'sage tuerkei'], [['Lieber Augustin', 'Dear Augustin', 'Sevgili Augustin'], 'sage at musik'],

  [['Elefant', 'Elephant', 'Fil'], 'tier gross wasser'], [['Pinguin', 'Penguin', 'Penguen'], 'tier wasser'], [['Hai', 'Shark', 'Köpek balığı'], 'tier wasser gefahr gross'], [['Blauwal', 'Blue whale', 'Mavi balina'], 'tier wasser gross reise'],
  [['Löwe', 'Lion', 'Aslan'], 'tier fell gefahr'], [['Katze', 'Cat', 'Kedi'], 'tier fell hof'], [['Kangal-Hund', 'Kangal dog', 'Kangal köpeği'], 'tier fell hof tuerkei gefahr'], [['Lipizzaner', 'Lipizzaner', 'Lipizzan atı'], 'tier fell hof at gross'],
  [['Kuh', 'Cow', 'İnek'], 'tier fell hof gross essen'], [['Huhn', 'Chicken', 'Tavuk'], 'tier hof essen'], [['Adler', 'Eagle', 'Kartal'], 'tier fliegen gefahr'], [['Biene', 'Bee', 'Arı'], 'tier fliegen essen'],
  [['Giraffe', 'Giraffe', 'Zürafa'], 'tier fell gross'], [['Schildkröte', 'Turtle', 'Kaplumbağa'], 'tier wasser hof'], [['Krokodil', 'Crocodile', 'Timsah'], 'tier wasser gefahr'], [['Papagei', 'Parrot', 'Papağan'], 'tier fliegen hof'],

  [['Koch', 'Chef', 'Aşçı'], 'beruf essen'], [['Kebabverkäufer', 'Kebab seller', 'Dönerci'], 'beruf essen tuerkei'], [['Feuerwehrmann', 'Firefighter', 'İtfaiyeci'], 'beruf wasser'], [['Zahnarzt', 'Dentist', 'Diş hekimi'], 'beruf wissen gefahr'],
  [['Pilot', 'Pilot', 'Pilot'], 'beruf fliegen reise'], [['Astronaut', 'Astronaut', 'Astronot'], 'beruf fliegen reise wissen'], [['Pirat', 'Pirate', 'Korsan'], 'beruf gefahr reise wasser'], [['Skilehrer', 'Ski instructor', 'Kayak öğretmeni'], 'beruf at'],
  [['Dirigent', 'Conductor', 'Orkestra şefi'], 'beruf musik'], [['Clown', 'Clown', 'Palyaço'], 'beruf'], [['Fiakerfahrer', 'Carriage driver', 'Faytoncu'], 'beruf at reise'], [['Zauberer', 'Magician', 'Sihirbaz'], 'beruf zauber'],
] as [Triple, string][]).map(([name, tags]) => ({ name, tags: tags.split(' ') }));
