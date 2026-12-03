const { isIP } = require('node:net');

const PUBLIC_GITHUB_DOMAINS = [
  'github.com',
  'githubusercontent.com',
  'github.io',
];

/**
 * @param {unknown} value
 * @returns {URL | null}
 */
function companyUpdateFeed(value) {
  if (typeof value !== 'string') {
    return null;
  }

  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/\.+$/, '');
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      isIP(hostname.replace(/^\[|\]$/g, '')) ||
      PUBLIC_GITHUB_DOMAINS.some(
        (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
      )
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

module.exports = { companyUpdateFeed };
