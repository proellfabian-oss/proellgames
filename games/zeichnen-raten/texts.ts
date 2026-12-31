import type { Texts } from '@spiele/game-sdk/i18n';

export const texts: Texts = {
  'Zeichnen und Raten': ['Draw and Guess', 'Çiz ve Tahmin Et'],
  'Eine Person zeichnet, alle anderen raten um die Wette.': ['One person draws, everyone else races to guess.', 'Bir kişi çizer, diğerleri yarışarak tahmin eder.'],
  'Reihum zeichnet eine Person. Sie wählt einen von drei Begriffen und zeichnet ihn mit Finger, Stift oder Maus. Buchstaben und Zahlen sind tabu.': ['Players take turns drawing. The drawer picks one of three words and draws it with a finger, pen or mouse. Letters and numbers are off limits.', 'Herkes sırayla çizer. Çizen kişi üç kelimeden birini seçer ve parmak, kalem veya fareyle çizer. Harf ve rakam yazmak yasak.'],
  'Alle anderen tippen gleichzeitig, was sie sehen. Dafür sind {n} Sekunden Zeit. Nach einer Weile werden bis zu zwei Buchstaben verraten.': ['Everyone else types what they see at the same time. There are {n} seconds. After a while up to two letters are revealed.', 'Diğerleri aynı anda gördüklerini yazar. Süre {n} saniye. Bir süre sonra en fazla iki harf açılır.'],
  'Groß und klein ist egal, und du darfst auf Deutsch, Englisch oder Türkisch raten.': ['Capital letters do not matter, and you may guess in German, English or Turkish.', 'Büyük küçük harf fark etmez; Almanca, İngilizce veya Türkçe tahmin edebilirsin.'],
  'Je schneller du es errätst, desto mehr Punkte bekommst du: {n} bis {m}.': ['The faster you guess, the more points you get: {n} to {m}.', 'Ne kadar hızlı bilirsen o kadar çok puan alırsın: {n} ile {m} arası.'],
  'Wer zeichnet, bekommt bis zu {n} Punkte, je nachdem, wie viele es erraten.': ['The drawer gets up to {n} points, depending on how many people guess it.', 'Çizen kişi, kaç kişinin bildiğine göre en fazla {n} puan alır.'],
  'Jede Person zeichnet zweimal, ab {n} Personen einmal. Danach gewinnt, wer die meisten Punkte hat.': ['Everyone draws twice, or once with {n} or more players. Then whoever has the most points wins.', 'Herkes iki kez çizer, {n} kişiden itibaren bir kez. Sonunda en çok puanı olan kazanır.'],
  'Du zeichnest gerade, raten müssen die anderen.': ['You are drawing, the others have to guess.', 'Şu an sen çiziyorsun, tahmin diğerlerinin işi.'],
  'Gerade zeichnet jemand anderes.': ['Someone else is drawing right now.', 'Şu an başkası çiziyor.'],

  // Oberfläche
  'Bild {n} von {total}': ['Drawing {n} of {total}', 'Çizim {n}/{total}'],
  'Was möchtest du zeichnen?': ['What would you like to draw?', 'Ne çizmek istersin?'],
  '{name} sucht einen Begriff aus …': ['{name} is choosing a word …', '{name} kelime seçiyor …'],
  'Zeichne: {word}': ['Draw: {word}', 'Çiz: {word}'],
  '{name} zeichnet': ['{name} is drawing', '{name} çiziyor'],
  'Es war: {word}': ['It was: {word}', 'Cevap: {word}'],
  'Was ist das?': ['What is it?', 'Bu ne?'],
  'Richtig! Du bekommst {n} Punkte.': ['Correct! You get {n} points.', 'Doğru! {n} puan kazandın.'],
  'Richtig! Warte auf die anderen.': ['Correct! Wait for the others.', 'Doğru! Diğerlerini bekle.'],
  '{name} hat es erraten!': ['{name} guessed it!', '{name} bildi!'],
  'Du hast es erraten!': ['You guessed it!', 'Bildin!'],
  'Niemand hat es erraten.': ['Nobody guessed it.', 'Kimse bilemedi.'],
  'Tipps erscheinen hier.': ['Guesses appear here.', 'Tahminler burada görünür.'],
};
