// The one line that tells, once per browser after an update, what is new.
// Only for a version with something worth a line: set the version and the text
// `news_text` in all languages with it; other releases leave both alone, and
// who has closed the line does not see it again.

const RELEASES_URL = "https://github.com/Skylolerr/ha-energy-flow-mapper/releases/tag";

/** The version the line is about. */
export const NEWS_VERSION = "0.14.1";

/** The release notes on GitHub; opened only when the user asks for them. */
export const NEWS_URL = `${RELEASES_URL}/v${NEWS_VERSION}`;

/** Where this browser keeps the version whose line it is done with. */
export const NEWS_KEY = "energy_flow_mapper.news";

/**
 * Whether the line is shown. Nothing is new in a fresh installation, which has
 * never written the energy settings (`used`).
 */
export function showNews(seen: string | null, used: boolean): boolean {
  return used && seen !== NEWS_VERSION;
}
