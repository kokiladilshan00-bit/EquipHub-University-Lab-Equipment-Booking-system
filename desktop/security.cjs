'use strict';

function getAppOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('EquipHub app URL must be an HTTPS origin.');
  }
  return url.origin;
}

function isTrustedUrl(value, origin) {
  try { return new URL(value).origin === origin && new URL(value).protocol === 'https:'; } catch { return false; }
}

function isExternalHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

module.exports = { getAppOrigin, isTrustedUrl, isExternalHttps };
