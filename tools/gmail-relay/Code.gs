function installBankAlertRelay() {
  verifyMailbox();
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('SCAN_FROM')) properties.setProperty('SCAN_FROM', String(Date.now()));
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'relayBankAlerts')) {
    ScriptApp.newTrigger('relayBankAlerts').timeBased().everyMinutes(15).create();
  }
}

function verifyMailbox() {
  const profile = Gmail.Users.getProfile('me');
  if (profile.emailAddress.toLowerCase() !== 'joshuadanmarianna@gmail.com') {
    throw new Error('Authorize this script from the bank-alert forwarding inbox.');
  }
}

function extractPlainText(part) {
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return Utilities.newBlob(Utilities.base64DecodeWebSafe(part.body.data)).getDataAsString('UTF-8');
  }
  return (part.parts || []).map(extractPlainText).filter(Boolean).join('\n');
}

function relayBankAlerts() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    verifyMailbox();
    const properties = PropertiesService.getScriptProperties();
    const origin = properties.getProperty('CORNUCOPIA_ORIGIN') || '';
    const secret = properties.getProperty('CORNUCOPIA_RELAY_SECRET');
    const scanFrom = Number(properties.getProperty('SCAN_FROM'));
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin) || !secret || !scanFrom) {
      throw new Error('Set the relay properties and run installBankAlertRelay first.');
    }
    const cutoff = Date.now();
    let pageToken;
    let created = 0;
    do {
      const page = Gmail.Users.Messages.list('me', {
        q: 'label:Cornucopia-Bank-Alerts after:' + Math.floor(scanFrom / 1000),
        maxResults: 100,
        pageToken
      });
      for (const item of page.messages || []) {
        const message = Gmail.Users.Messages.get('me', item.id, {format: 'full'});
        const receivedAt = Number(message.internalDate);
        if (receivedAt < scanFrom || receivedAt > cutoff) continue;
        const text = extractPlainText(message.payload) || message.snippet || '';
        const response = UrlFetchApp.fetch(origin + '/api/mail-suggestion', {
          method: 'post',
          contentType: 'application/json',
          headers: {Authorization: 'Bearer ' + secret},
          payload: JSON.stringify({id: item.id, text: text.slice(0, 100000), receivedAt}),
          followRedirects: false,
          muteHttpExceptions: true
        });
        const status = response.getResponseCode();
        if (status === 422) continue;
        if (status !== 200) throw new Error('Cornucopia relay returned HTTP ' + status);
        if (JSON.parse(response.getContentText()).created) created++;
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    // Re-scan the last hour to catch delayed Gmail indexing and label application.
    // Cornucopia deduplicates by message ID, so replay cannot create extra drafts.
    properties.setProperty('SCAN_FROM', String(Math.max(scanFrom, cutoff - 3600000)));
    console.log('Suggestions created: ' + created);
  } finally {
    lock.releaseLock();
  }
}
