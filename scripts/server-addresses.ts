/**
 * Addresses that the server answers, even in browsers that know the app. For
 * all others the app opens, offline too. Checked against path and query.
 */
export const SERVER_ADDRESSES = [
  // Downloads for people who host the app themselves
  /^\/self-host\//,
  // Files: pictures, sitemap.xml, robots.txt. No page of the app has a dot at the end of its path.
  /^[^?]*\.[a-z\d]+(\?|$)/i,
]
