// Stichworte für die Startseite.
// "ol" sind passende englische Schlagworte bei Open Library, mehrere mit "|" getrennt (dort sind Themen meist englisch erfasst).
// Ohne "ol" wird das Stichwort nur im deutschen Text bei Google Books gesucht.

export type Keyword = { de: string; ol?: string };
export type KeywordGroup = { name: string; items: Keyword[] };

export const GROUPS: KeywordGroup[] = [
  {
    name: "Genre",
    items: [
      { de: "Coming-of-Age", ol: "coming of age|bildungsromans|teenagers" },
      { de: "Jugendbuch", ol: "young adult fiction|juvenile fiction" },
      { de: "Kinderbuch", ol: "children's fiction|juvenile fiction|children's stories" },
      { de: "Horror", ol: "horror|horror stories|horror fiction|horror tales" },
      { de: "Krimi", ol: "detective and mystery stories|crime|murder" },
      { de: "Thriller", ol: "thrillers|thriller|suspense" },
      { de: "Fantasy", ol: "fantasy|fantasy fiction" },
      { de: "Science-Fiction", ol: "science fiction|science-fiction" },
      { de: "Mystery", ol: "mystery" },
      { de: "Abenteuer", ol: "adventure" },
      { de: "Liebesgeschichte", ol: "love stories|love|romance" },
      { de: "Historisch", ol: "historical fiction" },
      { de: "Humor", ol: "humor" },
      { de: "Dystopie", ol: "dystopias" },
      { de: "Superhelden", ol: "superheroes" },
      { de: "Western", ol: "westerns" },
      { de: "Märchen und Mythen", ol: "mythology" },
      { de: "Satire", ol: "satire" },
      { de: "Drama", ol: "drama" },
    ],
  },
  {
    name: "Stimmung",
    items: [
      { de: "Düster", ol: "dark fantasy" },
      { de: "Gruselig", ol: "ghost stories|horror|supernatural" },
      { de: "Spannend", ol: "suspense" },
      { de: "Cozy", ol: "cozy mystery" },
      { de: "Herzerwärmend" },
      { de: "Lustig", ol: "humorous stories" },
      { de: "Melancholisch" },
      { de: "Verstörend", ol: "psychological fiction" },
      { de: "Episch", ol: "epic fantasy" },
      { de: "Ruhig" },
      { de: "Schräg" },
      { de: "Romantisch", ol: "romance" },
    ],
  },
  {
    name: "Schauplatz",
    items: [
      { de: "Kleinstadt", ol: "small town|small towns|small town life|city and town life" },
      { de: "Großstadt", ol: "city and town life" },
      { de: "Dorf", ol: "villages|village life|country life" },
      { de: "Wald", ol: "forests" },
      { de: "Meer", ol: "sea stories" },
      { de: "Insel", ol: "islands" },
      { de: "Weltraum", ol: "space" },
      { de: "Schule", ol: "schools" },
      { de: "Internat", ol: "boarding schools" },
      { de: "Roadtrip", ol: "road" },
      { de: "Skandinavien", ol: "scandinavia" },
      { de: "Amerika", ol: "united states" },
    ],
  },
  {
    name: "Zeit",
    items: [
      { de: "Mittelalter", ol: "middle ages" },
      { de: "19. Jahrhundert", ol: "19th century" },
      { de: "20er", ol: "nineteen twenties" },
      { de: "50er", ol: "nineteen fifties" },
      { de: "70er", ol: "nineteen seventies" },
      { de: "80er", ol: "nineteen eighties" },
      { de: "90er", ol: "nineteen nineties" },
      { de: "Gegenwart" },
      { de: "Zukunft", ol: "future" },
    ],
  },
  {
    name: "Thema",
    items: [
      { de: "Freundschaft", ol: "friendship|friends" },
      { de: "Familie", ol: "families" },
      { de: "Außenseiter", ol: "outsiders" },
      { de: "Erste Liebe", ol: "first loves" },
      { de: "Rache", ol: "revenge" },
      { de: "Zeitreise", ol: "time travel" },
      { de: "Überleben", ol: "survival" },
      { de: "Magie", ol: "magic|wizards" },
      { de: "Geister", ol: "ghosts|ghost stories|haunted houses" },
      { de: "Vampire", ol: "vampires|vampire" },
      { de: "Hexen", ol: "witches|witchcraft" },
      { de: "Serienmörder", ol: "serial murderers" },
      { de: "Verschwörung", ol: "conspiracies" },
    ],
  },
  {
    name: "Form",
    items: [
      { de: "Kurz" },
      { de: "Dick und episch" },
      { de: "Einzelband" },
      { de: "Abgeschlossene Reihe" },
      { de: "Klassiker", ol: "classics" },
      { de: "Neu erschienen" },
      { de: "Geheimtipp" },
    ],
  },
];

const ALL = new Map(GROUPS.flatMap((g) => g.items).map((k) => [k.de.toLowerCase(), k]));

/** Findet zu einem eingegebenen Wort das bekannte Stichwort, sonst ein freies Stichwort. */
export function toKeyword(word: string): Keyword {
  return ALL.get(word.trim().toLowerCase()) ?? { de: word.trim() };
}

/** Stichworte, die nur die Auswahl steuern und nicht als Suchbegriff taugen. */
export const FORM_ONLY = new Set(["kurz", "dick und episch", "einzelband", "abgeschlossene reihe", "neu erschienen", "geheimtipp", "gegenwart"]);
