import { localizedGuide } from "@/lib/i18n/route-copy";
import { indexedSiteLanguages, localizedHref, type PublicLocale } from "@/lib/i18n/locale";
import { SEO_BRAND_NAME, SEO_CONTACT, SEO_PLACE_WORDS, seoAbsoluteUrl } from "@/lib/seo/site";

const words = {
  en: {
    language: "English", heading: "Luxury dahabiya Nile cruises in Egypt",
    pages: "Plan your cruise", dates: "Sailing dates and prices", voyages: "All itineraries",
    cabins: "Cabins and suites", charter: "Private charter", journal: "Nile travel guides",
    contact: "Contact and reservations", office: "Office", versions: "Languages",
  },
  it: {
    language: "Italiano", heading: "Crociere di lusso in dahabiya sul Nilo in Egitto",
    pages: "Organizzare la crociera", dates: "Partenze e prezzi", voyages: "Tutti gli itinerari",
    cabins: "Cabine e suite", charter: "Charter privato", journal: "Guide di viaggio sul Nilo",
    contact: "Contatti e prenotazioni", office: "Ufficio", versions: "Lingue",
  },
  de: {
    language: "Deutsch", heading: "Luxusreisen mit der Dahabiya auf dem Nil in Ägypten",
    pages: "Reiseplanung", dates: "Reisetermine und Preise", voyages: "Alle Reiserouten",
    cabins: "Kabinen und Suiten", charter: "Privatcharter", journal: "Reiseführer für den Nil",
    contact: "Kontakt und Reservierung", office: "Büro", versions: "Sprachen",
  },
  ru: {
    language: "Русский", heading: "Роскошные круизы на дахабии по Нилу в Египте",
    pages: "Планирование круиза", dates: "Даты отправления и цены", voyages: "Все маршруты",
    cabins: "Каюты и люксы", charter: "Частный чартер", journal: "Путеводители по Нилу",
    contact: "Контакты и бронирование", office: "Офис", versions: "Языки",
  },
} satisfies Record<PublicLocale, Record<string, string>>;

function guideUrl(locale: PublicLocale) {
  return seoAbsoluteUrl(locale === "en" ? "/llms.txt" : `/${locale}/llms.txt`);
}

/** Static editorial content only. Use the same translated FAQs and routes as
 * the public home page. Availability belongs on the live sailing calendar. */
export function discoveryGuide(locale: PublicLocale) {
  const guide = localizedGuide(locale);
  const t = words[locale];
  const place = SEO_PLACE_WORDS[locale];
  const link = (label: string, href: string) =>
    `[${label}](${seoAbsoluteUrl(localizedHref(href, locale))})`;
  const languages = indexedSiteLanguages();
  const versions = languages.map((lang) => `- [${words[lang].language}](${guideUrl(lang)})`);
  const usd = new Intl.NumberFormat(locale, {
    style: "currency", currency: "USD", currencyDisplay: "code", minimumFractionDigits: 0,
  });
  const voyages = guide.voyages.map((v) =>
    `- ${link(v.route, v.href)} — ${v.nightsLabel}, ${guide.days(v.days)}, ${guide.departureDay(v.departureDay)}, ${guide.from} ${usd.format(v.fromCents / 100)}`,
  );
  const pages = [
    link(t.heading, "/"), link(t.dates, "/cruises-list"), link(t.voyages, "/voyages"),
    link(t.cabins, "/suites"), link(t.charter, "/charter"), link(t.journal, "/blogs"),
    link(t.contact, "/contact"),
  ];
  const answers = guide.faq.map((q) => {
    const source = q.link ? `\n\n${link(q.link.label, q.link.href)}` : "";
    return `### ${q.question}\n\n${q.answer}${source}`;
  });
  const body = [
    `# ${SEO_BRAND_NAME} — ${t.heading}`, `> ${guide.intro}`,
    `## ${t.versions}`, versions.join("\n"),
    `## ${guide.ledgerLabel}`, voyages.join("\n"), guide.note,
    `## ${t.pages}`, pages.map((item) => `- ${item}`).join("\n"),
    `## ${guide.faqLabel}`, answers.join("\n\n"),
    `## ${t.contact}`,
    [
      `- ${SEO_CONTACT.email}`,
      `- WhatsApp · ${SEO_CONTACT.telephoneDisplay}`,
      `- ${t.office} · ${place.streetAddress}, ${place.addressLocality}, ${place.country}`,
    ].join("\n"),
  ].join("\n\n");
  return new Response(body + "\n", {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Language": locale,
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      Link: languages.map((lang) => `<${guideUrl(lang)}>; rel="alternate"; hreflang="${lang}"`).join(", "),
    },
  });
}
