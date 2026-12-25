function installBankAlertRelay() {
  const properties = PropertiesService.getScriptProperties();
  relaySettings(properties);
  if (!properties.getProperty('SCAN_FROM')) properties.setProperty('SCAN_FROM', String(Date.now()));
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'relayBankAlerts')) {
    ScriptApp.newTrigger('relayBankAlerts').timeBased().everyMinutes(15).create();
  }
}

function relaySettings(properties) {
  const defaultMailbox = 'joshuadanmarianna@gmail.com';
  const route = (properties.getProperty('CORNUCOPIA_RELAY_ROUTE') || '').trim();
  if (route && route !== 'marianna' && !/^[a-f0-9]{32}$/.test(route)) {
    throw new Error('Use the relay ID shown in Cornucopia.');
  }
  const mailbox = route ? (properties.getProperty('CORNUCOPIA_MAILBOX_EMAIL') || '').trim().toLowerCase() : defaultMailbox;
  if (route && !mailbox) {
    throw new Error('Set CORNUCOPIA_MAILBOX_EMAIL to the configured forwarding inbox.');
  }
  const profile = Gmail.Users.getProfile('me');
  if (profile.emailAddress.toLowerCase() !== mailbox) {
    throw new Error('Authorize this script from the configured bank-alert forwarding inbox.');
  }
  const origin = (properties.getProperty('CORNUCOPIA_ORIGIN') || '').trim();
  const secret = (properties.getProperty('CORNUCOPIA_RELAY_SECRET') || '').trim();
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin) || !secret) {
    throw new Error('Set CORNUCOPIA_ORIGIN and CORNUCOPIA_RELAY_SECRET.');
  }
  const label = (properties.getProperty('CORNUCOPIA_GMAIL_LABEL') || 'Cornucopia-Bank-Alerts').trim();
  return {url: origin + '/api/mail-suggestion' + (route ? '/' + route : ''), secret, label, mailbox};
}

function decodeBody(data) {
  try {
    if (typeof data === 'string') {
      // Gmail can omit padding or return wrapped Base64URL text.
      const encoded = data.replace(/\s/g, '').replace(/=+$/, '');
      if (!/^[\w-]+$/.test(encoded) || encoded.length % 4 === 1) return '';
      data = Utilities.base64DecodeWebSafe(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '='));
    } else if (ArrayBuffer.isView(data) && 'length' in data) {
      data = Array.from(data);
    } else if (!Array.isArray(data)) {
      return '';
    }
    return Utilities.newBlob(data).getDataAsString('UTF-8').trim();
  } catch {
    // The relay falls back to the Gmail snippet if no readable plain text remains.
    return '';
  }
}

function extractPlainText(part) {
  if (!part) return '';
  if (part.mimeType === 'text/plain') {
    const text = decodeBody(part.body?.data);
    // Some bank emails put only a dash in the plain-text alternative.
    return /^[-–—\s]+$/.test(text) ? '' : text;
  }
  return (part.parts || []).map(extractPlainText).filter(Boolean).join('\n');
}

function extractHtmlText(part) {
  if (!part) return '';
  if (part.mimeType !== 'text/html') return (part.parts || []).map(extractHtmlText).filter(Boolean).join('\n');
  return decodeBody(part.body?.data)
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:td|th)\b[^>]*>/gi, ' ')
    .replace(/<\/?(?:tr|p|div|li|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function relayBankAlerts() {
  scanBankAlerts(false);
}

// Run from the editor to recheck recent mail without moving the scheduled scan window.
function replayRecentBankAlerts() {
  scanBankAlerts(true);
}

function scanBankAlerts(replay) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    console.log('Bank alert relay skipped because another scan is running.');
    return;
  }
  try {
    const properties = PropertiesService.getScriptProperties();
    const {url, secret, label, mailbox} = relaySettings(properties);
    const cutoff = Date.now();
    const scanFrom = replay ? cutoff - 86400000 : Number(properties.getProperty('SCAN_FROM'));
    if (!scanFrom) throw new Error('Run installBankAlertRelay first.');
    const gmailLabel = (Gmail.Users.Labels.list('me').labels || []).find(item => item.name === label);
    if (!gmailLabel) throw new Error('Create the configured label in the forwarding inbox.');
    const counts = {listed: 0, outsideWindow: 0, unparsed: 0, alreadyProcessed: 0, created: 0};
    let pageToken;
    do {
      const page = Gmail.Users.Messages.list('me', {
        labelIds: [gmailLabel.id],
        q: 'after:' + Math.floor(scanFrom / 1000),
        maxResults: 100,
        pageToken
      });
      for (const item of page.messages || []) {
        counts.listed++;
        const message = Gmail.Users.Messages.get('me', item.id, {format: 'full'});
        const receivedAt = Number(message.internalDate);
        if (receivedAt < scanFrom || receivedAt > cutoff) {
          counts.outsideWindow++;
          continue;
        }
        const text = extractPlainText(message.payload) || extractHtmlText(message.payload) || message.snippet || '';
        const response = UrlFetchApp.fetch(url, {
          method: 'post',
          contentType: 'application/json',
          headers: {Authorization: 'Bearer ' + secret},
          payload: JSON.stringify({id: item.id, text: text.slice(0, 100000), receivedAt, mailbox, label}),
          followRedirects: false,
          muteHttpExceptions: true
        });
        const status = response.getResponseCode();
        if (status === 422) {
          counts.unparsed++;
          continue;
        }
        if (status !== 200) throw new Error('Cornucopia relay returned HTTP ' + status);
        if (JSON.parse(response.getContentText()).created) counts.created++;
        else counts.alreadyProcessed++;
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    // Re-scan the last hour to catch delayed Gmail indexing and label application.
    // Cornucopia deduplicates by message ID, so replay cannot create extra drafts.
    if (!replay) properties.setProperty('SCAN_FROM', String(Math.max(scanFrom, cutoff - 3600000)));
    console.log('Bank alert relay ' + JSON.stringify({
      mode: replay ? 'replay' : 'regular',
      from: new Date(scanFrom).toISOString(),
      through: new Date(cutoff).toISOString(),
      ...counts
    }));
  } finally {
    lock.releaseLock();
  }
}
