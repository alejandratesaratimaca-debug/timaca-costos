/**
 * SIGMA · Google Apps Script · Sincronización automática Drive -> Vercel -> Supabase
 *
 * Configuración requerida en "Configuración del proyecto -> Propiedades del script":
 *   - SIGMA_API_URL     : URL base en Vercel (ej. https://timaca-costos.vercel.app o Preview de reestructuracion-sigma)
 *   - DRIVE_SYNC_SECRET : mismo secreto configurado en Vercel (DRIVE_SYNC_SECRET)
 *   - VERCEL_BYPASS     : (opcional) Protection Bypass for Automation si apunta a un Preview protegido
 *
 * Nunca escribas secretos directamente en este código.
 * Ejecuta `instalarTriggerCada10Minutos()` una sola vez para activar la sincronización automática.
 */

const SIGMA_DRIVE_FOLDERS = [
  '1gyqJelzanvUTKq4i-cWIz8fWHwv1vdO7', // Costos Indirectos
  '1W0gloKhzSUVvrllignw8PuFcRduJ2XOD', // Horas Máquina
  '1CCrPLAcikcdvS-0mwbSJyJQBBdP0HH8l', // Mano de Obra Directa
];

function collectFolderMetadata_(folderId, mapOut, depth) {
  if (depth > 4) return;
  const folder = DriveApp.getFolderById(folderId);
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    mapOut[file.getId()] = file.getLastUpdated().toISOString();
  }
  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    const sub = subFolders.next();
    collectFolderMetadata_(sub.getId(), mapOut, depth + 1);
  }
}

function computeSignature_(fileMetadata) {
  const keys = Object.keys(fileMetadata).sort();
  const raw = keys.map(function (k) {
    return k + ':' + fileMetadata[k];
  }).join('|');
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return digest.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function sincronizarSigmaDrive() {
  const props = PropertiesService.getScriptProperties();
  const apiUrl = (props.getProperty('SIGMA_API_URL') || '').replace(/\/+$/, '');
  const secret = props.getProperty('DRIVE_SYNC_SECRET') || '';
  const vercelBypass = (props.getProperty('VERCEL_BYPASS') || '').trim();

  if (!apiUrl || !secret) {
    throw new Error('Faltan propiedades del script: SIGMA_API_URL y/o DRIVE_SYNC_SECRET.');
  }

  const fileMetadata = {};
  for (let i = 0; i < SIGMA_DRIVE_FOLDERS.length; i++) {
    collectFolderMetadata_(SIGMA_DRIVE_FOLDERS[i], fileMetadata, 0);
  }

  const currentSignature = computeSignature_(fileMetadata);
  const lastSignature = props.getProperty('LAST_SYNC_SIGNATURE') || '';
  if (lastSignature && currentSignature === lastSignature) {
    Logger.log('Sin cambios en Drive desde la última sincronización exitosa. No se llama a Vercel.');
    return;
  }

  const headers = {
    Authorization: 'Bearer ' + secret,
  };
  if (vercelBypass) {
    headers['x-vercel-protection-bypass'] = vercelBypass;
  }

  let hasMore = true;
  let round = 0;
  const maxRounds = 12;

  while (hasMore && round < maxRounds) {
    round += 1;
    const response = UrlFetchApp.fetch(apiUrl + '/api/preliminar/sync', {
      method: 'post',
      contentType: 'application/json',
      headers: headers,
      payload: JSON.stringify({
        maxFiles: 12,
        fileMetadata: fileMetadata,
      }),
      muteHttpExceptions: true,
    });

    const code = response.getResponseCode();
    const text = response.getContentText();
    if (code < 200 || code >= 300) {
      throw new Error('SIGMA sync HTTP ' + code + ': ' + text);
    }

    const json = JSON.parse(text);
    Logger.log('Ronda ' + round + ': procesados=' + json.processed + ', omitidos=' + json.skipped + ', pendientes=' + json.remaining + ', alertas=' + json.alertsCount);
    hasMore = Boolean(json.hasMore);
  }

  if (!hasMore) {
    props.setProperty('LAST_SYNC_SIGNATURE', currentSignature);
  }
}

function instalarTriggerCada10Minutos() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sincronizarSigmaDrive') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('sincronizarSigmaDrive')
    .timeBased()
    .everyMinutes(10)
    .create();
}
