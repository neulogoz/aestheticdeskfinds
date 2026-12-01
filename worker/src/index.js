// Aesthetic Desk Finds — affiliate redirect Worker.
//
// One job only: /go/<slug> 302-redirects to an Amazon URL from the
// allowlist below. Anything else gets a 404. There is NO open redirect:
// a slug that is not in LINKS can never redirect anywhere.
//
// How to add a link (after verifying it in Amazon Associates):
//   1. Confirm the ASIN, the current listing, and your Associates tag.
//   2. Add one line: "slug": "https://www.amazon.com/dp/<ASIN>?tag=<YOUR-TAG>"
//   3. Use https://aestheticdeskfinds.com/go/<slug> in the article.
//   4. Deploy with: npx wrangler deploy   (from the worker/ folder)
//
// The allowlist is EMPTY on purpose: on 1 Dec 2026 the live site showed
// a DAWNTREES felt desk mat (36x12 in, Dark Gray, $24.99) and two
// placeholder links (amazon.com/dp/contoh2, contoh3), but the text fetch
// did not expose any Amazon destination URL, so no destination could be
// verified. Do not guess an ASIN or a tag — verify first, then add it.

const LINKS = {
  // TODO: add verified links here, one per line, e.g.:
  // "dawntree-felt-desk-mat-36x12": "https://www.amazon.com/dp/<ASIN>?tag=<YOUR-TAG>",
};

const SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};

function withHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/go\/([a-z0-9-]+)\/?$/);

    if (!match) {
      return withHeaders(
        new Response("Not found. Affiliate links live under /go/<slug>.", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        }),
      );
    }

    const target = LINKS[match[1]];
    if (!target) {
      return withHeaders(
        new Response(
          "This link is not live yet — the product is still being verified. See the guide it came from for details.",
          { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } },
        ),
      );
    }

    // 302 (not 301): the destination can change, and a temporary
    // redirect keeps the /go/ URL as the stable, editable address.
    return withHeaders(Response.redirect(target, 302));
  },
};
