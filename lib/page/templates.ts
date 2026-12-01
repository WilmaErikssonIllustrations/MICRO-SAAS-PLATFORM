import { DEFAULT_BOX } from "@/lib/page/box";
import { type PageData, pageConfig } from "@/lib/page/config";
import { DEFAULT_IMAGE_EDIT, type ImageSettings } from "@/lib/page/image-edit";
import { templateImage } from "@/lib/page/template-images";

// Starting points for a new page: an empty page, or a template built from
// the ordinary blocks (so everything in it can be edited as usual). They
// are meant to inspire: finished-looking pages with photos (public/
// templates/), a serif for headings and one calm palette, so people see
// what they can build. A template has no logic of its own: "Kassa" is a
// layout for a checkout page, with a button to link to a payment page.

type Block = PageData["content"][number];
type Components = typeof pageConfig.components;

/** A block with its type's defaults, these props and a fresh id. */
function block<T extends keyof Components>(type: T, props: Record<string, unknown> = {}): Block {
  return {
    type,
    props: { ...pageConfig.components[type].defaultProps, ...props, id: `${type}-${crypto.randomUUID()}` },
  } as Block;
}

// One palette and type pairing for all templates, so pages made from them
// look like one site.
const INK = "#111114"; // dark sections and buttons
const CREAM = "#f6f1ea"; // light sections
const GOLD = "#a8834f"; // accents: small headings, buttons on dark
const MUTED = "#5d5a57"; // body text on light
const SERIF = "Playfair Display";
const SANS = "DM Sans";

/** Every template page's fonts: headings in the serif, text in the sans. */
const TEMPLATE_ROOT = { headingFont: SERIF, bodyFont: SANS };

const typography = (size: number, letterSpacing = 0, lineHeight = 0) => ({ size, letterSpacing, lineHeight });

/** A large photo with a dark tint and the page's title on it. */
function hero(
  title: string,
  subtitle: string,
  image: string,
  options: { cta?: string; link?: string; height?: number; align?: "left" | "center" } = {},
) {
  return block("Hero", {
    title,
    subtitle,
    image: templateImage(image),
    imageFit: "cover",
    mobileFit: "same",
    overlay: "dark",
    heroHeight: options.height ?? 80,
    heroHeightUnit: "vh",
    align: options.align ?? "left",
    ctaText: options.cta ?? "",
    ctaLink: options.link ?? "#",
    titleTypography: typography(115, -10),
    subtitleColor: "#ece6dc",
    subtitleTypography: typography(110),
    buttonColor: GOLD,
    buttonTextColor: "#ffffff",
  });
}

/** A small spaced-out line in gold above a heading, e.g. "OM OSS". */
const eyebrow = (text: string, align: "left" | "center" = "left") =>
  block("Text", {
    content: align === "center" ? `<p style="text-align: center">${text}</p>` : `<p>${text}</p>`,
    color: GOLD,
    typography: typography(80, 220),
    textStyle: { bold: true },
    spacing: { top: 0, bottom: 0, left: 0, right: 0 },
  });

const heading = (text: string, align: "left" | "center" = "left", size = 135) =>
  block("Heading", { text, align, level: "h2", typography: typography(size, -15, 115) });

const subheading = (text: string, align: "left" | "center" = "left") =>
  block("Heading", { text, level: "h3", align, typography: typography(105) });

/** Body text; `color` "" follows the background (light on dark sections). */
const text = (html: string, color = MUTED) => block("Text", { content: html, color, typography: typography(105, 0, 170) });

const centered = (html: string, color = MUTED) =>
  text(html.replace(/<p>/g, '<p style="text-align: center">'), color);

function button(label: string, options: { align?: "left" | "center"; color?: string; textColor?: string; href?: string } = {}) {
  return block("Button", {
    label,
    href: options.href ?? "#",
    align: options.align ?? "left",
    color: options.color ?? INK,
    textColor: options.textColor ?? "",
  });
}

/** A photo with rounded corners, cropped to `aspect`. */
const photo = (name: string, aspect: ImageSettings["aspect"] = "4:3", alt = "") =>
  block("Image", {
    src: templateImage(name),
    alt,
    // "wide", not "full": a full-width image drops its rounded corners, and
    // this lines it up with the text beside and below it.
    width: "wide",
    edit: { ...DEFAULT_IMAGE_EDIT, aspect, radius: "lg" },
  });

/** A rounded card or band with inner space; `width` 0 is the full page. */
function section(bgColor: string, content: Block[], options: { padding?: number; radius?: number; width?: number } = {}) {
  return block("Section", {
    bgColor,
    bgBox: { ...DEFAULT_BOX, padding: options.padding ?? 56, radius: options.radius ?? 28, width: options.width ?? 1180 },
    content,
  });
}

/** 2-4 columns; `columns[i]` goes in column i. */
function columns(columns: Block[][], widths: number[] = []) {
  const [left = [], right = [], third = [], fourth = []] = columns;
  return block("Columns", { count: columns.length, widths, left, right, third, fourth });
}

const space = (size: "sm" | "md" | "lg" = "md") => block("Spacer", { size });

/** A photo, a short heading and a line of text: one of three offers. */
const feature = (image: string, title: string, body: string) => [photo(image), subheading(title), text(`<p>${body}</p>`)];

export const PAGE_TEMPLATES = {
  home: {
    label: "Startsida",
    image: "skyline",
    hint: "Stor bild, tre erbjudanden, om oss, ett omdöme och en avslutning",
    blocks: () => [
      hero("Skapa något människor minns", "Design, strategi och omtanke i varje detalj, för företag som vill sticka ut.", "skyline", {
        cta: "Boka ett möte",
        link: "mailto:hej@exempel.se",
        height: 88,
      }),
      space("lg"),
      eyebrow("VAD VI GÖR", "center"),
      heading("Allt du behöver för att synas", "center"),
      centered("<p>Från första idé till färdig upplevelse. Byt texterna och bilderna mot dina egna.</p>"),
      columns([
        feature("coffee-bar", "Upplevelser", "Miljöer och möten som får kunderna att komma tillbaka."),
        feature("boutique", "Varumärke", "En tydlig röst och ett utseende som känns igen direkt."),
        feature("tea", "Detaljer", "Det lilla extra som gör skillnad, varje gång."),
      ]),
      space("lg"),
      section(INK, [
        columns(
          [
            [photo("architecture", "3:4")],
            [
              space("sm"),
              eyebrow("OM OSS"),
              heading("Kvalitet som känns", "left", 125),
              text(
                "<p>Vi är en liten studio med stora ambitioner. Vi tar oss tid att förstå vad som gör just dig unik, och bygger allt annat kring det.</p><p>Resultatet: något som håller i längden.</p>",
                "",
              ),
              button("Läs mer om oss", { color: GOLD, textColor: "#ffffff" }),
            ],
          ],
          [45, 55],
        ),
      ]),
      space("lg"),
      block("Text", {
        content: '<p style="text-align: center">”Det bästa beslutet vi tog i år. Allt kändes genomtänkt, från första mötet till sista detaljen.”</p>',
        font: SERIF,
        color: INK,
        typography: typography(165, -10, 140),
        textStyle: { italic: true },
      }),
      centered("<p>Anna Lind, grundare av Studio Lind</p>", GOLD),
      space("lg"),
      section(CREAM, [
        heading("Redo att ta nästa steg?", "center"),
        centered("<p>Berätta vad du drömmer om, så hör vi av oss inom en arbetsdag.</p>"),
        button("Kontakta oss", { align: "center", href: "mailto:hej@exempel.se" }),
      ], { padding: 72 }),
      space("lg"),
    ],
  },
  about: {
    label: "Om oss",
    image: "portrait",
    hint: "Er historia, era värderingar och teamet, med bilder",
    blocks: () => [
      hero("Vi tror på det personliga", "Vilka vi är, vad vi gör och varför vi gör det.", "portrait", { height: 70 }),
      space("lg"),
      columns(
        [
          [
            eyebrow("VÅR HISTORIA"),
            heading("Från en idé vid köksbordet"),
            text(
              "<p>Berätta hur allt började: vem som startade, vilket problem ni ville lösa och vad som gör er annorlunda.</p><p>Klicka på texten för att skriva er egen, och byt bilden mot en av er.</p>",
            ),
          ],
          [photo("cafe")],
        ],
        [48, 52],
      ),
      space("lg"),
      section(CREAM, [
        eyebrow("VÅRA VÄRDERINGAR", "center"),
        heading("Det här står vi för", "center"),
        columns([
          [section("#ffffff", [subheading("Kvalitet"), text("<p>Vi gör färre saker, men gör dem ordentligt.</p>")], { padding: 28, radius: 20, width: 0 })],
          [section("#ffffff", [subheading("Omtanke"), text("<p>Varje kund ska känna sig sedd och väl bemött.</p>")], { padding: 28, radius: 20, width: 0 })],
          [section("#ffffff", [subheading("Hållbarhet"), text("<p>Material och partner som håller länge.</p>")], { padding: 28, radius: 20, width: 0 })],
        ]),
      ]),
      space("lg"),
      columns(
        [
          [photo("gathering")],
          [
            eyebrow("TEAMET"),
            heading("Människorna bakom"),
            text("<p>Presentera de som gör jobbet. Ett ansikte och några ord skapar förtroende snabbare än något annat.</p>"),
            button("Kontakta oss", { href: "mailto:hej@exempel.se" }),
          ],
        ],
        [52, 48],
      ),
      space("lg"),
    ],
  },
  services: {
    label: "Tjänster",
    image: "studio",
    hint: "Tre paket med priser, så går det till och en avslutning",
    blocks: () => [
      hero("Tjänster som gör skillnad", "Välj det paket som passar dig, eller låt oss sätta ihop något eget.", "studio", { height: 65 }),
      space("lg"),
      eyebrow("PRISER", "center"),
      heading("Enkla paket, tydliga priser", "center"),
      space("sm"),
      columns([
        [
          section(CREAM, [
            subheading("Start"),
            heading("4 900 kr", "left", 120),
            text("<ul><li>Ett första möte</li><li>En tydlig plan</li><li>Leverans inom två veckor</li></ul>"),
            button("Välj Start"),
          ], { padding: 32, radius: 24, width: 0 }),
        ],
        [
          section(INK, [
            eyebrow("POPULÄRAST"),
            subheading("Mellan"),
            heading("9 900 kr", "left", 120),
            text("<ul><li>Allt i Start</li><li>Tre omgångar ändringar</li><li>Personlig kontakt</li></ul>", ""),
            button("Välj Mellan", { color: GOLD, textColor: "#ffffff" }),
          ], { padding: 32, radius: 24, width: 0 }),
        ],
        [
          section(CREAM, [
            subheading("Premium"),
            heading("19 900 kr", "left", 120),
            text("<ul><li>Allt i Mellan</li><li>Uppföljning i tre månader</li><li>Förtur till nya tjänster</li></ul>"),
            button("Välj Premium"),
          ], { padding: 32, radius: 24, width: 0 }),
        ],
      ]),
      space("lg"),
      columns(
        [
          [photo("desk")],
          [
            eyebrow("SÅ GÅR DET TILL"),
            heading("Tre steg till färdigt"),
            text(
              "<p><strong>1. Vi lyssnar.</strong> Ett första samtal om vad du vill uppnå.</p><p><strong>2. Vi bygger.</strong> Du får se och tycka till längs vägen.</p><p><strong>3. Vi levererar.</strong> Klart, och vi finns kvar om du behöver oss.</p>",
            ),
          ],
        ],
        [50, 50],
      ),
      space("lg"),
      section(INK, [
        heading("Osäker på vilket paket?", "center"),
        centered("<p>Hör av dig, så hjälper vi dig att välja.</p>", ""),
        button("Kontakta oss", { align: "center", color: GOLD, textColor: "#ffffff", href: "mailto:hej@exempel.se" }),
      ], { padding: 64 }),
      space("lg"),
    ],
  },
  contact: {
    label: "Kontakt",
    image: "towers",
    hint: "Kontaktuppgifter, ett formulär och var ni finns",
    blocks: () => [
      hero("Låt oss prata", "Vi svarar oftast inom en arbetsdag.", "towers", { height: 60 }),
      space("lg"),
      columns(
        [
          [
            eyebrow("KONTAKT"),
            heading("Vi hörs snart"),
            text("<p>Skriv en rad i formuläret, eller hör av dig direkt.</p>"),
            subheading("E-post"),
            text("<p>hej@exempel.se</p>"),
            subheading("Telefon"),
            text("<p>070-123 45 67, vardagar 9–17</p>"),
          ],
          [
            section(CREAM, [subheading("Skicka ett meddelande"), block("Form", { buttonColor: INK, width: "wide", align: "left" })], {
              padding: 36,
              radius: 24,
              width: 0,
            }),
          ],
        ],
        [42, 58],
      ),
      space("lg"),
      columns(
        [
          [photo("gathering")],
          [
            eyebrow("BESÖK OSS"),
            heading("Välkommen in"),
            text("<p>Gatan 1, 123 45 Staden</p><p>Måndag–fredag 10–18<br>Lördag 11–15</p>"),
          ],
        ],
        [55, 45],
      ),
      space("lg"),
    ],
  },
  checkout: {
    label: "Kassa",
    image: "boutique",
    hint: "Ordersammanfattning och en knapp till betalningen",
    blocks: () => [
      hero("Kassa", "Kontrollera din beställning och gå vidare till betalningen.", "boutique", { height: 45 }),
      space("lg"),
      columns(
        [
          [
            section(CREAM, [
              subheading("Din beställning"),
              text(
                "<p><strong>Produkt 1</strong><br>Storlek M · 1 st · 199 kr</p><p><strong>Produkt 2</strong><br>Svart · 1 st · 299 kr</p><hr><p>Frakt: 49 kr</p><h3>Totalt: 547 kr</h3>",
              ),
            ], { padding: 36, radius: 24, width: 0 }),
          ],
          [
            section(INK, [
              subheading("Betalning"),
              text("<ul><li>Kort, Swish eller Klarna</li><li>Säker, krypterad betalning</li><li>Fri retur inom 30 dagar</li></ul>", ""),
              button("Gå till betalning →", { color: GOLD, textColor: "#ffffff" }),
            ], { padding: 36, radius: 24, width: 0 }),
          ],
        ],
        [58, 42],
      ),
      space("sm"),
      centered("<p>Frågor om din beställning? Mejla hej@exempel.se.</p>"),
      space("lg"),
    ],
  },
  thanks: {
    label: "Tack",
    image: "tea",
    hint: "En bekräftelse efter ett köp eller formulär",
    blocks: () => [
      hero("Tack!", "Vi har tagit emot din beställning och skickar en bekräftelse till din e-post.", "tea", {
        height: 70,
        align: "center",
        cta: "Tillbaka till startsidan",
      }),
      space("lg"),
      eyebrow("VAD HÄNDER NU?", "center"),
      heading("Tre enkla steg", "center"),
      columns([
        [section(CREAM, [heading("1", "left", 150), subheading("Bekräftelse"), text("<p>Du får ett mejl med allt du beställt.</p>")], { padding: 32, radius: 24, width: 0 })],
        [section(CREAM, [heading("2", "left", 150), subheading("Vi packar"), text("<p>Vi gör i ordning din order inom 1–2 dagar.</p>")], { padding: 32, radius: 24, width: 0 })],
        [section(CREAM, [heading("3", "left", 150), subheading("Leverans"), text("<p>Du får ett spårningsnummer när paketet skickas.</p>")], { padding: 32, radius: 24, width: 0 })],
      ]),
      space("lg"),
    ],
  },
} as const;

export type PageTemplate = keyof typeof PAGE_TEMPLATES;

/** A template's preview picture (its top photo). */
export const templatePreview = (template: PageTemplate) => templateImage(PAGE_TEMPLATES[template].image);

export const isPageTemplate = (value: unknown): value is PageTemplate =>
  typeof value === "string" && Object.hasOwn(PAGE_TEMPLATES, value);

/** Gives every block (also in slots) a fresh id, so a copied page doesn't share ids with the original. */
export function withFreshIds(data: PageData): PageData {
  const fresh = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(fresh);
    if (!value || typeof value !== "object") return value;
    const object = value as Record<string, unknown>;
    if (typeof object.type === "string" && object.props && typeof object.props === "object") {
      const props = fresh(object.props) as Record<string, unknown>;
      return { ...object, props: { ...props, id: `${object.type}-${crypto.randomUUID()}` } };
    }
    return Object.fromEntries(Object.entries(object).map(([key, entry]) => [key, fresh(entry)]));
  };
  return { ...data, content: fresh(data.content) as PageData["content"] };
}

/** A template's blocks (fresh ids each time) and the fonts it is designed with. */
export function templateContent(template: PageTemplate) {
  return { content: [...PAGE_TEMPLATES[template].blocks()], root: TEMPLATE_ROOT };
}

/** A new page: empty, or from a template. Its name and uploaded fonts come from the site. */
export function newPageData(template: PageTemplate | null): PageData {
  const defaults = pageConfig.root!.defaultProps!;
  if (!template) return { root: { props: { ...defaults } }, content: [] } as PageData;
  const { content, root } = templateContent(template);
  return { root: { props: { ...defaults, ...root } }, content } as PageData;
}
