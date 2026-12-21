import type { PublicLocale } from "@/lib/i18n/locale";

/** Short search variants keep the full editorial heading on the article and in JSON-LD. */
const ARTICLE_SEARCH_TITLES: Record<PublicLocale, Record<string, string>> = {
  en: {
    "the-most-relaxing-way-to-explore-egypt-sailing-the-nile": "Slow Travel in Egypt by Nile Sailboat",
    "what-is-a-dahabiya-nile-cruise-complete-beginner-guide": "What Is a Dahabiya Nile Cruise? A Beginner’s Guide",
    "why-the-nile-was-the-most-important-trade-route-in-ancient-egypt": "How the Nile Shaped Trade in Ancient Egypt",
    "luxury-travel-in-egypt-what-to-expect-on-a-dahabiya-cruise": "What to Expect on a Luxury Dahabiya Cruise",
    "sailing-from-aswan-to-luxor-on-a-dahabiya-nile-cruise": "Aswan to Luxor by Dahabiya",
    "5-quiet-nile-spots-for-stunning-honeymoon-captures": "5 Quiet Nile Spots for Honeymoon Photos",
    "best-places-to-visit-along-the-nile-with-a-dahabiya-cruise": "Best Places to Visit on a Dahabiya Nile Cruise",
    "nile-cruise-or-luxury-dahabiya-which-one-to-choose": "Nile Cruise Ship or Dahabiya? How to Choose",
  },
  de: {
    "the-most-relaxing-way-to-explore-egypt-sailing-the-nile": "Ägypten in Ruhe erleben – Segeln auf dem Nil",
    "best-clothes-for-nile-cruise-weather-in-egypt": "Kleidung und Wetter auf der Nilkreuzfahrt",
    "what-to-pack-for-a-dahabiya-nile-cruise": "Packliste für die Dahabiya auf dem Nil",
    "how-is-a-dahabiya-different-from-a-nile-cruise": "Dahabiya und Kreuzfahrtschiff – die Unterschiede",
    "luxury-travel-in-egypt-what-to-expect-on-a-dahabiya-cruise": "Luxus an Bord einer Dahabiya in Ägypten",
    "best-places-to-visit-along-the-nile-with-a-dahabiya-cruise": "Die schönsten Stopps einer Dahabiya am Nil",
    "dahabiya-cruise-cost-explained-whats-included": "Dahabiya in Ägypten – Preise und Leistungen",
    "exploring-esna-temples-history-nile-charm": "Esna am Nil – Chnum-Tempel und Altstadt",
    "nile-cruise-or-luxury-dahabiya-which-one-to-choose": "Nilkreuzfahrt im Vergleich – Schiff oder Dahabiya?",
    "what-is-a-dahabiya-nile-cruise-complete-beginner-guide": "Dahabiya – die erste Segelreise auf dem Nil",
  },
  it: {
    "best-clothes-for-nile-cruise-weather-in-egypt": "Clima sul Nilo e abiti per la crociera",
    "why-a-dahabiya-cruise-feels-like-time-travel": "In dahabiya sul Nilo, un viaggio nel tempo",
    "the-most-relaxing-way-to-explore-egypt-sailing-the-nile": "L’Egitto con calma, a vela sul Nilo",
    "what-to-pack-for-a-dahabiya-nile-cruise": "La valigia per una crociera in dahabiya",
    "why-the-nile-was-the-most-important-trade-route-in-ancient-egypt": "Il commercio sul Nilo nell’antico Egitto",
    "how-is-a-dahabiya-different-from-a-nile-cruise": "Dahabiya e nave da crociera – le differenze",
    "luxury-travel-in-egypt-what-to-expect-on-a-dahabiya-cruise": "Il lusso di una dahabiya in Egitto",
    "why-choose-a-dahabiya-cruise-in-egypt": "Perché viaggiare in dahabiya sul Nilo?",
    "5-quiet-nile-spots-for-stunning-honeymoon-captures": "Luna di miele sul Nilo – 5 luoghi per le foto",
    "best-time-for-dahabiya-nile-cruise": "Quando partire in dahabiya sul Nilo",
    "dahabiya-cruise-cost-explained-whats-included": "Dahabiya in Egitto – prezzi e servizi inclusi",
    "exploring-esna-temples-history-nile-charm": "Esna sul Nilo – il tempio di Khnum e la città",
    "nile-cruise-or-luxury-dahabiya-which-one-to-choose": "Sul Nilo in nave o in dahabiya? Guida alla scelta",
    "what-is-a-dahabiya-nile-cruise-complete-beginner-guide": "Il primo viaggio in dahabiya sul Nilo",
  },
  ru: {
    "why-travelers-love-slow-travel-on-the-nile": "Неспешное путешествие по Нилу",
    "the-most-relaxing-way-to-explore-egypt-sailing-the-nile": "Египет без спешки – под парусом по Нилу",
    "tips-for-first-time-travelers-on-the-nile": "Первый круиз по Нилу – советы для поездки",
    "why-a-dahabiya-cruise-feels-like-time-travel": "На дахабии по Нилу – путешествие во времени",
    "dahabiya-cruise-cost-explained-whats-included": "Круиз на дахабии – что входит в стоимость",
    "why-the-nile-was-the-most-important-trade-route-in-ancient-egypt": "Нил и торговля в Древнем Египте",
    "what-is-a-dahabiya-nile-cruise-complete-beginner-guide": "Первое путешествие по Нилу на дахабии",
    "luxury-travel-in-egypt-what-to-expect-on-a-dahabiya-cruise": "Отдых в Египте на борту роскошной дахабии",
  },
};

export function blogSearchTitle(locale: PublicLocale, slug: string, heading: string) {
  const title = ARTICLE_SEARCH_TITLES[locale][slug] ?? heading;
  const branded = `${title} | Hathor Journal`;
  return branded.length <= 60 ? branded : `${title} | Hathor`;
}
