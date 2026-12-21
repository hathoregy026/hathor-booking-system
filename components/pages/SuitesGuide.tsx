import { localizedHref, type PublicLocale } from "@/lib/i18n/locale";
import { ROOM_COLLECTION_LINKS } from "@/lib/room-collection-editorial";
import type { SuitesLiveText } from "@/lib/suites-live-text";

const guide = {
  en: {
    label: "Compare rooms",
    groupTitle: "One suite or two cabins?",
    groupAdvice: "For a family of four, a suite keeps everyone together and gives you a place to unwind while the children sleep. Two couples may prefer a cabin each, especially if one pair likes an early start. Both options are on the lower deck. If you choose two cabins, ask which ones are close together before booking.",
    cabins: "For two guests who prefer separate beds, ask for a twin cabin. The 22 m² cabins also come with a king bed. Both layouts have a wide window overlooking the river.",
    suites: "If you want space to sit together after a day ashore, a 46 m² suite sleeps up to four guests. Each has a private Jacuzzi and panoramic windows.",
    royal: "The 56 m² Royal Suite has two bathrooms, a useful difference when four people are getting ready for an early excursion. It’s the only category on the main deck.",
    advice: "Tell us your sailing dates, the number of adults and children in your party and how you would like the beds arranged. We can check which rooms are available together on the same departure.",
  },
  de: {
    label: "Zimmer vergleichen",
    groupTitle: "Eine Suite oder zwei Kabinen?",
    groupAdvice: "In einer Suite kann eine vierköpfige Familie zusammenbleiben. Wenn die Kinder schon schlafen, können die Eltern den Abend in der Sitzecke ausklingen lassen. Für zwei Paare sind getrennte Kabinen oft angenehmer, besonders wenn ein Paar gerne früh aufsteht. Beide Varianten liegen auf dem Unterdeck. Fragen Sie vor der Buchung, welche Kabinen nahe beieinander liegen.",
    cabins: "Wenn Sie zu zweit reisen und getrennte Betten wünschen, fragen Sie nach einer Zweibettkabine. Die 22 m² großen Kabinen gibt es auch mit Kingsize-Bett. Beide Varianten haben ein großes Fenster mit Blick auf den Nil.",
    suites: "Wer nach dem Landgang gern zusammen am Fenster sitzt, findet in der 46 m² großen Suite Platz für bis zu vier Gäste. Jede Suite verfügt über einen eigenen Whirlpool und Panoramafenster.",
    royal: "Die 56 m² große Royal Suite hat zwei Badezimmer. Das ist besonders praktisch, wenn sich vier Gäste morgens für einen frühen Ausflug fertig machen. Nur diese Kategorie liegt auf dem Hauptdeck.",
    advice: "Nennen Sie uns Ihren Reisetermin, die Anzahl der Erwachsenen und Kinder und die gewünschte Bettenaufteilung. Wir prüfen, welche Kabinen und Suiten auf derselben Reise gemeinsam verfügbar sind.",
  },
  it: {
    label: "Confronta le camere",
    groupTitle: "Una suite o due cabine?",
    groupAdvice: "In una suite, una famiglia di quattro persone può stare insieme e i genitori possono rilassarsi nel salottino mentre i bambini dormono. Due coppie potrebbero preferire una cabina ciascuna, soprattutto se una delle due ama alzarsi presto. Entrambe le soluzioni si trovano sul ponte inferiore. Prima di prenotare, ci chieda quali cabine sono vicine tra loro.",
    cabins: "Se viaggia in coppia e preferisce due letti separati, chieda una cabina doppia con letti singoli. Le cabine di 22 m² sono disponibili anche con letto king size. Entrambe le soluzioni hanno un’ampia finestra sul Nilo.",
    suites: "Per chi ama ritrovarsi dopo una giornata di visite, la suite di 46 m² offre spazio per un massimo di quattro ospiti. Ogni suite dispone di una vasca idromassaggio privata e finestre panoramiche.",
    royal: "La Royal Suite di 56 m² ha due bagni, un vantaggio quando quattro persone si preparano per un’escursione di prima mattina. È l’unica categoria sul ponte principale.",
    advice: "Ci indichi le date del viaggio, il numero di adulti e bambini e la disposizione dei letti che preferisce. Possiamo verificare quali cabine e suite sono disponibili insieme per la stessa partenza.",
  },
  ru: {
    label: "Сравнить каюты",
    groupTitle: "Один люкс или две каюты?",
    groupAdvice: "Семье из четырёх человек удобно разместиться в одном люксе. Когда дети уснут, родители смогут провести вечер в зоне отдыха. Если вы путешествуете двумя парами, каждой паре может быть удобнее в отдельной каюте, особенно если кто-то любит вставать рано. Оба варианта доступны на нижней палубе. Перед бронированием уточните, какие каюты расположены рядом.",
    cabins: "Если вы путешествуете вдвоём и предпочитаете спать раздельно, попросите каюту с двумя односпальными кроватями. Есть и вариант с большой двуспальной кроватью. Площадь каждой каюты составляет 22 м², из широкого окна открывается вид на Нил.",
    suites: "В люксе площадью 46 м² удобно собраться вместе после экскурсии. Здесь могут разместиться до четырёх гостей. В каждом люксе есть собственная гидромассажная ванна и панорамные окна.",
    royal: "В королевском люксе площадью 56 м² две ванные комнаты. Это удобно, когда четверо гостей собираются на раннюю экскурсию. Только люксы этой категории расположены на главной палубе.",
    advice: "Сообщите нам даты путешествия, количество взрослых и детей и ваши пожелания по размещению. Мы проверим, какие каюты и люксы можно забронировать вместе на один рейс.",
  },
};

/** A native disclosure works even if the interactive tour cannot start. */
export function SuitesGuide({ locale, copy }: { locale: PublicLocale; copy: SuitesLiveText }) {
  const words = guide[locale];
  const rooms = {
    cabins: [copy.cabinTitle, copy.cabinDeck],
    suites: [copy.suiteTitle, copy.suiteDeck],
    royal: [copy.royalTitle, copy.royalDeck],
  };
  return (
    <details className="suites-guide">
      <summary>{words.label}</summary>
      <article tabIndex={0} aria-label={words.label}>
        <h2>{copy.collectionLabel}</h2>
        <p>{copy.collectionBody}</p>
        {ROOM_COLLECTION_LINKS.map(({ key, href }) => (
          <section key={key}>
            <small>{rooms[key][1]}</small>
            <h3><a href={localizedHref(href, locale)}>{rooms[key][0]}</a></h3>
            <p>{words[key]}</p>
            {key === "cabins" && (
              <>
                <a href={localizedHref("/rooms/luxury-king-room", locale)}>Luxury King Bed</a>
                <a href={localizedHref("/rooms/luxury-twin-room", locale)}>Luxury Twin Bed</a>
              </>
            )}
          </section>
        ))}
        <section>
          <h3>{words.groupTitle}</h3>
          <p>{words.groupAdvice}</p>
        </section>
        <section>
          <h3>{copy.storyLabel}</h3>
          <p>{copy.storyBody}</p>
          <p>{copy.qualityTwoBody}</p>
          <p>{words.advice}</p>
          <a href={localizedHref("/voyages", locale)}>{copy.heroVoyagesCta}</a>
          <a href={localizedHref("/contact", locale)}>{copy.reservationsLabel}</a>
        </section>
      </article>
    </details>
  );
}
