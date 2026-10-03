// Which visitors are not people (docs/DATA_MODEL.md, "How events are recorded"): search and
// SEO crawlers, link previewers, audit tools, scripted clients and automation. Their visits
// are never recorded. HeadlessChrome is among them, which keeps every automated browser check
// on this machine out of a student's analytics. Real in-app browsers (Instagram, LinkedIn,
// Pinterest) are people and are recorded.

const BOT_PATTERN = new RegExp(
  [
    // Search and SEO bots.
    "bot\\b",
    "bot/",
    "crawl",
    "spider",
    "slurp",
    "bingpreview",
    "applebot",
    "yandex",
    "baidu",
    "duckduckbot",
    "semrush",
    "ahrefs",
    "mj12",
    "petalbot",
    // Link previewers.
    "facebookexternalhit",
    "facebot",
    "embedly",
    "whatsapp/",
    "telegrambot",
    "discordbot",
    "slackbot",
    "skypeuripreview",
    "linkedinbot",
    "twitterbot",
    "pinterestbot",
    // Audit and monitoring tools.
    "headlesschrome",
    "lighthouse",
    "pagespeed",
    "gtmetrix",
    "pingdom",
    "uptimerobot",
    // Scripted clients.
    "curl",
    "wget",
    "python",
    "httpclient",
    "okhttp",
    "go-http",
    "java/",
    "node-fetch",
    "undici",
    "axios",
    // Automation.
    "phantomjs",
    "selenium",
    "puppeteer",
    "playwright",
  ].join("|"),
  "i",
);

/** Whether a user agent is a bot, a script or an automated browser; an empty or missing one counts as a bot. */
export function isBot(userAgent: string | null | undefined): boolean {
  const ua = userAgent?.trim() ?? "";
  if (!ua) return true;
  return BOT_PATTERN.test(ua);
}
