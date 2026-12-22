export const discoverySources = [
  "google", "google-ad", "other-search", "social", "ai", "recommendation", "agent", "email", "return", "other",
] as const;
export type Discovery = typeof discoverySources[number];

export const discoveryCopy = {
  en: ["How did you first hear about Hathor?", "Optional", "Google search", "A Google ad", "Another search engine", "Social media", "ChatGPT or another AI assistant", "Friends or family", "Travel agent", "Email", "I’ve travelled with Hathor before", "Other"],
  de: ["Wie haben Sie von Hathor erfahren?", "Freiwillig", "Google-Suche", "Google-Anzeige", "Andere Suchmaschine", "Soziale Medien", "ChatGPT oder eine andere KI", "Freunde oder Familie", "Reisebüro", "E-Mail", "Ich bin bereits mit Hathor gereist", "Sonstiges"],
  it: ["Come ha scoperto Hathor?", "Facoltativo", "Ricerca su Google", "Annuncio Google", "Altro motore di ricerca", "Social media", "ChatGPT o un altro assistente IA", "Amici o familiari", "Agenzia di viaggi", "Email", "Ho già viaggiato con Hathor", "Altro"],
  ru: ["Как вы узнали о Hathor?", "Необязательно", "Поиск в Google", "Реклама в Google", "Другая поисковая система", "Социальные сети", "ChatGPT или другой ИИ-помощник", "Друзья или семья", "Турагентство", "Электронная почта", "Я уже путешествовал с Hathor", "Другое"],
} as const;

export function discoveryLabel(value: unknown): string | null {
  const index = discoverySources.findIndex(source => source === value);
  return index < 0 ? null : discoveryCopy.en[index + 2] ?? null;
}
