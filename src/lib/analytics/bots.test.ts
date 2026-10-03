import { describe, expect, it } from "vitest";
import { isBot } from "./bots";

const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

describe("isBot", () => {
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "Mozilla/5.0 (compatible; AhrefsBot/7.0)",
    "facebookexternalhit/1.1",
    "WhatsApp/2.23.20.0",
    "Mozilla/5.0 (compatible; Discordbot/2.0)",
    "LinkedInBot/1.0 (compatible; Mozilla/5.0)",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/130.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Linux) Chrome-Lighthouse",
    "curl/8.4.0",
    "python-requests/2.31",
    "node-fetch/1.0",
    "axios/1.6.0",
    "Mozilla/5.0 Puppeteer",
    "",
  ])("filters %s", (ua) => {
    expect(isBot(ua)).toBe(true);
  });

  it("keeps people and their in-app browsers", () => {
    expect(isBot(CHROME_ANDROID)).toBe(false);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(isBot(`${CHROME_ANDROID} Instagram 312.0.0.32.112 Android`)).toBe(false);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Mobile/15E148 [LinkedInApp]")).toBe(false);
    expect(isBot(`${CHROME_ANDROID} [Pinterest/Android]`)).toBe(false);
    expect(isBot(null)).toBe(true);
  });
});
