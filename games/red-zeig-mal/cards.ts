/** Begriffe: Deutsch, Englisch, Türkisch. Raten darf man in jeder der drei Sprachen. Gezeichnet wird mit den Wörtern aus „Zeichnen und Raten“. Hier ergänzen. */
export type Triple = [de: string, en: string, tr: string];

/** Zum Erklären */
export const TALK: Triple[] = [
  ['Hochzeit', 'Wedding', 'Düğün'], ['Schwiegermutter', 'Mother-in-law', 'Kaynana'], ['Trinkgeld', 'Tip', 'Bahşiş'], ['Stau', 'Traffic jam', 'Trafik sıkışıklığı'], ['Urlaub', 'Holiday', 'Tatil'],
  ['Nachbar', 'Neighbour', 'Komşu'], ['Führerschein', 'Driving licence', 'Ehliyet'], ['Heimweh', 'Homesickness', 'Sıla hasreti'], ['Flohmarkt', 'Flea market', 'Bit pazarı'], ['Muskelkater', 'Sore muscles', 'Kas ağrısı'],
  ['Geburtstag', 'Birthday', 'Doğum günü'], ['Zahnarzt', 'Dentist', 'Diş hekimi'], ['Überraschung', 'Surprise', 'Sürpriz'], ['Feierabend', 'End of work', 'Paydos'], ['Passwort', 'Password', 'Şifre'],
  ['Donau', 'Danube', 'Tuna'], ['Bosporus', 'Bosphorus', 'İstanbul Boğazı'], ['Kaffeehaus', 'Coffee house', 'Kahvehane'], ['Sauna', 'Sauna', 'Sauna'], ['Hamam', 'Hammam', 'Hamam'],
  ['Walzer', 'Waltz', 'Vals'], ['Dirndl', 'Dirndl', 'Dirndl'], ['Lederhose', 'Lederhosen', 'Deri pantolon'], ['Baklava', 'Baklava', 'Baklava'], ['Kaiserschmarrn', 'Shredded pancake', 'Parçalanmış pankek'],
  ['Schwarzfahrer', 'Fare dodger', 'Kaçak yolcu'], ['Parkplatz', 'Parking space', 'Park yeri'], ['Rolltreppe', 'Escalator', 'Yürüyen merdiven'], ['Aufzug', 'Lift', 'Asansör'], ['Wecker', 'Alarm clock', 'Çalar saat'],
  ['Mückenstich', 'Mosquito bite', 'Sivrisinek ısırığı'], ['Sonnenbrand', 'Sunburn', 'Güneş yanığı'], ['Schluckauf', 'Hiccups', 'Hıçkırık'], ['Gänsehaut', 'Goosebumps', 'Tüylerin diken diken olması'], ['Muttersprache', 'Mother tongue', 'Ana dil'],
  ['Zwilling', 'Twin', 'İkiz'], ['Geheimnis', 'Secret', 'Sır'], ['Gerücht', 'Rumour', 'Dedikodu'], ['Kompliment', 'Compliment', 'İltifat'], ['Ausrede', 'Excuse', 'Bahane'],
  ['Steuern', 'Taxes', 'Vergi'], ['Rechnung', 'Bill', 'Hesap'], ['Lotterie', 'Lottery', 'Piyango'], ['Erfindung', 'Invention', 'İcat'], ['Demokratie', 'Democracy', 'Demokrasi'],
  ['Schwerkraft', 'Gravity', 'Yer çekimi'], ['Echo', 'Echo', 'Yankı'], ['Schatten', 'Shadow', 'Gölge'], ['Jahreszeit', 'Season', 'Mevsim'], ['Mitternacht', 'Midnight', 'Gece yarısı'],
  ['Opernball', 'Opera ball', 'Opera balosu'], ['Reisepass', 'Passport', 'Pasaport'], ['Dolmetscher', 'Interpreter', 'Tercüman'], ['Türsteher', 'Bouncer', 'Kapı görevlisi'], ['Hausmeister', 'Caretaker', 'Kapıcı'],
  ['Akku', 'Battery', 'Pil'], ['Selfie', 'Selfie', 'Özçekim'], ['Untertitel', 'Subtitles', 'Altyazı'], ['Ohrwurm', 'Catchy tune', 'Dile dolanan şarkı'], ['Generalprobe', 'Dress rehearsal', 'Genel prova'],
  ['Schnäppchen', 'Bargain', 'Kelepir'], ['Gutschein', 'Voucher', 'Hediye çeki'], ['Umzug', 'Moving house', 'Taşınma'], ['Mitbewohner', 'Flatmate', 'Ev arkadaşı'], ['Fernbedienung', 'Remote control', 'Uzaktan kumanda'],
  ['Schulglocke', 'School bell', 'Okul zili'], ['Klassenfahrt', 'School trip', 'Okul gezisi'], ['Elfmeter', 'Penalty kick', 'Penaltı'], ['Schiedsrichter', 'Referee', 'Hakem'], ['Halbzeit', 'Half-time', 'Devre arası'],
];

/** Zum Vorspielen. Die Emojis sind der Tipp, den ein Bot gibt. */
export const MIME: { word: Triple; clue: string[] }[] = [
  [['Zähne putzen', 'Brushing teeth', 'Diş fırçalamak'], '🪥 🦷 😁'], [['Schlafen', 'Sleeping', 'Uyumak'], '😴 🛏️ 🌙'], [['Kochen', 'Cooking', 'Yemek yapmak'], '👨‍🍳 🍳 🔥'], [['Autofahren', 'Driving', 'Araba kullanmak'], '🚗 🛣️ 🙌'],
  [['Schwimmen', 'Swimming', 'Yüzmek'], '🏊 🌊 🩳'], [['Ski fahren', 'Skiing', 'Kayak yapmak'], '⛷️ ❄️ ⛰️'], [['Telefonieren', 'Making a phone call', 'Telefonla konuşmak'], '📞 👂 💬'], [['Haare föhnen', 'Blow-drying hair', 'Saç kurutmak'], '💇 💨 🔥'],
  [['Fußball spielen', 'Playing football', 'Futbol oynamak'], '⚽ 🥅 🦶'], [['Gitarre spielen', 'Playing guitar', 'Gitar çalmak'], '🎸 🎶 🤘'], [['Klavier spielen', 'Playing piano', 'Piyano çalmak'], '🎹 🎶 👐'], [['Tanzen', 'Dancing', 'Dans etmek'], '💃 🕺 🎶'],
  [['Weinen', 'Crying', 'Ağlamak'], '😭 💧 😢'], [['Niesen', 'Sneezing', 'Hapşırmak'], '🤧 👃 💨'], [['Fotografieren', 'Taking a photo', 'Fotoğraf çekmek'], '📸 😁 🖼️'], [['Angeln', 'Fishing', 'Balık tutmak'], '🎣 🐟 ⏳'],
  [['Bügeln', 'Ironing', 'Ütü yapmak'], '👕 🔥 💨'], [['Staubsaugen', 'Vacuuming', 'Süpürmek'], '🧹 🔌 🏠'], [['Einkaufen', 'Shopping', 'Alışveriş yapmak'], '🛒 🛍️ 💶'], [['Heiratsantrag', 'Marriage proposal', 'Evlenme teklifi'], '🧎 💍 ❤️'],
  [['Boxen', 'Boxing', 'Boks yapmak'], '🥊 👊 😵'], [['Reiten', 'Horse riding', 'Ata binmek'], '🐎 🤠 🙌'], [['Radfahren', 'Cycling', 'Bisiklete binmek'], '🚲 🦵 💨'], [['Zaubern', 'Doing magic', 'Sihirbazlık yapmak'], '🎩 🐇 ✨'],
  [['Bergsteigen', 'Mountain climbing', 'Dağa tırmanmak'], '🧗 ⛰️ 🥾'], [['Kuchen backen', 'Baking a cake', 'Kek pişirmek'], '🎂 🥚 🔥'], [['Baby wickeln', 'Changing a nappy', 'Bebek bezi değiştirmek'], '👶 💩 🤢'], [['Müll rausbringen', 'Taking out the rubbish', 'Çöpü çıkarmak'], '🗑️ 🚪 🤢'],
  [['Schneemann bauen', 'Building a snowman', 'Kardan adam yapmak'], '⛄ ❄️ 🥕'], [['Spaghetti essen', 'Eating spaghetti', 'Spagetti yemek'], '🍝 😋 🍴'], [['Zwiebel schneiden', 'Chopping an onion', 'Soğan doğramak'], '🧅 🔪 😭'], [['Tee einschenken', 'Pouring tea', 'Çay koymak'], '🫖 🍵 👐'],
  [['Kebab essen', 'Eating a kebab', 'Kebap yemek'], '🥙 😋 🌶️'], [['Fenster putzen', 'Cleaning windows', 'Cam silmek'], '🪟 🧽 ✨'], [['Rasen mähen', 'Mowing the lawn', 'Çim biçmek'], '🌿 ✂️ 🏡'], [['Blumen gießen', 'Watering flowers', 'Çiçek sulamak'], '🌷 💧 🌱'],
  [['Gewichtheben', 'Weightlifting', 'Halter kaldırmak'], '🏋️ 💪 😤'], [['Seiltänzer', 'Tightrope walker', 'İp cambazı'], '🎪 🪢 😨'], [['Dirigent', 'Conductor', 'Orkestra şefi'], '🎼 🎻 👐'], [['Kellner', 'Waiter', 'Garson'], '🤵 🍽️ ☕'],
  [['Friseur', 'Hairdresser', 'Kuaför'], '💈 ✂️ 💇'], [['Feuerwehrmann', 'Firefighter', 'İtfaiyeci'], '🚒 🔥 💧'], [['Polizist', 'Police officer', 'Polis'], '👮 🚓 🛑'], [['Astronaut', 'Astronaut', 'Astronot'], '🚀 🌙 ⭐'],
  [['Roboter', 'Robot', 'Robot'], '🤖 🔌 ⚙️'], [['Zombie', 'Zombie', 'Zombi'], '🧟 🧠 🌙'], [['Gorilla', 'Gorilla', 'Goril'], '🦍 🍌 👊'], [['Känguru', 'Kangaroo', 'Kanguru'], '🦘 👶 👝'],
  [['Pinguin', 'Penguin', 'Penguen'], '🐧 ❄️ 🐟'], [['Huhn', 'Chicken', 'Tavuk'], '🐔 🥚 🌽'], [['Schlange', 'Snake', 'Yılan'], '🐍 👅 🌵'], [['Elefant', 'Elephant', 'Fil'], '🐘 💧 👃'],
  [['Achterbahn', 'Roller coaster', 'Hız treni'], '🎢 😱 🙌'], [['Horrorfilm', 'Horror film', 'Korku filmi'], '🎬 😱 👻'], [['Zahnschmerzen', 'Toothache', 'Diş ağrısı'], '🦷 😵 🤕'], [['Seekrank', 'Seasick', 'Deniz tutması'], '🚢 🌊 🤢'],
  [['Verschlafen', 'Oversleeping', 'Uyuyakalmak'], '⏰ 😴 😱'], [['Handy verloren', 'Lost phone', 'Kayıp telefon'], '📱 ❓ 😱'], [['Regentanz', 'Rain dance', 'Yağmur dansı'], '🌧️ 💃 🥁'], [['Yoga', 'Yoga', 'Yoga'], '🧘 🌅 🙏'],
].map(([word, clue]) => ({ word: word as Triple, clue: (clue as string).split(' ') }));

/** Auswahl zum Antippen: Alles, was in einem Tipp vorkommt, und ein paar Helfer. Sortiert, damit zusammengehörige nicht nebeneinander liegen. */
export const EMOJIS = [...new Set([...MIME.flatMap((m) => m.clue), '👍', '👎', '➕', '➡️', '🔼', '🔽', '👨', '👩', '🐾', '☀️', '🍺', '🎁'])].sort();

/** Schwere Begriffe zum Zeichnen. Die leichteren kommen aus „Zeichnen und Raten“. */
export const SKETCH: Triple[] = [
  ['Geldautomat', 'Cash machine', 'Bankamatik'], ['Albtraum', 'Nightmare', 'Kâbus'], ['Waschmaschine', 'Washing machine', 'Çamaşır makinesi'], ['Stromausfall', 'Power cut', 'Elektrik kesintisi'], ['Skilift', 'Ski lift', 'Telesiyej'],
  ['Bauchweh', 'Stomach ache', 'Karın ağrısı'], ['Geisterbahn', 'Ghost train', 'Korku tüneli'], ['Wasserfall', 'Waterfall', 'Şelale'], ['Sandburg', 'Sandcastle', 'Kumdan kale'], ['Flughafen', 'Airport', 'Havalimanı'],
  ['Zahnfee', 'Tooth fairy', 'Diş perisi'], ['Lagerfeuer', 'Campfire', 'Kamp ateşi'], ['Vogelscheuche', 'Scarecrow', 'Korkuluk'], ['Kreuzfahrt', 'Cruise', 'Gemi turu'], ['Schatzkarte', 'Treasure map', 'Hazine haritası'],
  ['Marionette', 'Puppet', 'Kukla'], ['Zebrastreifen', 'Zebra crossing', 'Yaya geçidi'], ['Weltraum', 'Outer space', 'Uzay'], ['Sonnenuntergang', 'Sunset', 'Gün batımı'], ['Erdbeben', 'Earthquake', 'Deprem'],
  ['Zirkus', 'Circus', 'Sirk'], ['Bauernhof', 'Farm', 'Çiftlik'], ['Lawine', 'Avalanche', 'Çığ'], ['Flaschenpost', 'Message in a bottle', 'Şişedeki mesaj'],
];

const names = (list: string) => list.split(', ');
/** Was nicht hier steht, ist leicht und bringt 3 Schritte. */
export const LEVELS: Record<4 | 5, Set<string>> = {
  4: new Set([
    ...names('Trinkgeld, Muskelkater, Überraschung, Feierabend, Donau, Walzer, Dirndl, Kaiserschmarrn, Mückenstich, Schluckauf, Zwilling, Geheimnis, Schatten, Reisepass, Türsteher, Hausmeister, Akku, Schnäppchen, Gutschein, Mitbewohner, Klassenfahrt, Elfmeter, Schiedsrichter, Halbzeit, Mitternacht'),
    ...names('Kochen, Bergsteigen, Zaubern, Kuchen backen, Schneemann bauen, Spaghetti essen, Tee einschenken, Kebab essen, Fenster putzen, Rasen mähen, Blumen gießen, Dirigent, Friseur, Feuerwehrmann, Zombie, Yoga, Einkaufen, Känguru, Staubsaugen'),
    ...names('Schnitzel, Riesenrad, Teppich, Moschee, Straßenbahn, Geige, Schmetterling, Krake, Kamel, Suppe, Popcorn, Badewanne, Kühlschrank, Säge, Besen, Spiegel, Rucksack, Hubschrauber, Traktor, Motorrad, Leuchtturm, Windmühle, Vulkan, Strand, Trommel, Klavier, Schaukel, Schatzkiste, Pirat, Gespenst, Hexe, Engel, Clown, Koch, Bart'),
  ]),
  5: new Set([
    ...names('Heimweh, Muttersprache, Gerücht, Ausrede, Erfindung, Demokratie, Schwerkraft, Echo, Kompliment, Dolmetscher, Untertitel, Ohrwurm, Generalprobe, Gänsehaut, Bosporus, Schwarzfahrer, Steuern, Lotterie, Jahreszeit, Opernball'),
    ...names('Heiratsantrag, Horrorfilm, Seekrank, Verschlafen, Handy verloren, Regentanz, Zahnschmerzen, Seiltänzer, Astronaut, Achterbahn, Zwiebel schneiden, Müll rausbringen, Baby wickeln, Polizist, Kellner'),
    ...SKETCH.map((w) => w[0]),
  ]),
};
