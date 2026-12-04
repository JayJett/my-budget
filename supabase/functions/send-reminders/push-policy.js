/* The delivery routes reviewed for H1. Treat subscription paths and queries as opaque. */
const LABEL = "[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?";
const endpointSyntax = /^https:\/\/([A-Za-z0-9.-]+)(?::443)?(\/[A-Za-z0-9._~!$&()*+,;=:@%/?-]+)$/;
const routes = [
  "fcm[.]googleapis[.]com/(wp|fcm/send)/[A-Za-z0-9._~:+-]+",
  "updates[.]push[.]services[.]mozilla[.]com/wpush/v[12]/[A-Za-z0-9._~-]+",
  LABEL + "[.]push[.]apple[.]com/[A-Za-z0-9._~/-]+",
  LABEL + "[.]notify[.]windows[.]com/[A-Za-z0-9._~/-]*[?]token=([A-Za-z0-9._~-]|%2[Ff]|%2[Bb]|%3[Dd])+",
];
const providers = new RegExp("^(" + routes.join("|") + ")$");

export function pushEndpoint(value) {
  if (typeof value !== "string" || value.length >= 1000) return null;
  const match = endpointSyntax.exec(value);
  if (!match || match[0] !== value) return null;
  const host = match[1].toLowerCase();
  const route = match[2];
  if (!providers.test(host + route) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(route.split("?")[0])) return null;
  const endpoint = "https://" + host + route;
  return new URL(endpoint).href === endpoint ? endpoint : null;
}
