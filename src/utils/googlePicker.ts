export interface PickedGoogleSheet {
  id: string;
  name: string;
  url: string;
}

export interface OpenGoogleSheetsPickerOptions {
  accessToken: string;
  appId?: string;
  developerKey?: string;
  /** Optional spreadsheet IDs to pre-navigate Google Picker directly to (Jan 2025 setFileIds API). */
  fileIds?: string[];
  title?: string;
}

const GAPI_SCRIPT_SRC = 'https://apis.google.com/js/api.js';
let pickerLoadPromise: Promise<any> | null = null;

/**
 * Extracts a Google Spreadsheet ID from either a raw ID or a full Google Sheets / Drive URL.
 */
export function extractGoogleSpreadsheetId(input: string): string {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const urlMatch = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const driveIdMatch = raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/i);
  if (driveIdMatch?.[1]) return driveIdMatch[1];
  return raw.replace(/\s+/g, '');
}

function loadGooglePickerApi(): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in a browser.'));
  }
  const win = window as any;
  if (win.google?.picker?.PickerBuilder) {
    return Promise.resolve(win.google.picker);
  }
  if (pickerLoadPromise) return pickerLoadPromise;

  pickerLoadPromise = new Promise((resolve, reject) => {
    const loadPickerModule = () => {
      try {
        const gapi = (window as any).gapi;
        if (!gapi || typeof gapi.load !== 'function') {
          pickerLoadPromise = null;
          reject(new Error('Could not initialize Google API loader.'));
          return;
        }
        gapi.load('picker', {
          callback: () => {
            const picker = (window as any).google?.picker;
            if (!picker?.PickerBuilder) {
              pickerLoadPromise = null;
              reject(new Error('Google Picker library failed to load.'));
              return;
            }
            resolve(picker);
          },
          onerror: () => {
            pickerLoadPromise = null;
            reject(new Error('Failed to load Google Picker library.'));
          },
          timeout: 15000,
          ontimeout: () => {
            pickerLoadPromise = null;
            reject(new Error('Timed out while loading Google Picker.'));
          },
        });
      } catch (err) {
        pickerLoadPromise = null;
        reject(err);
      }
    };

    if ((window as any).gapi?.load) {
      loadPickerModule();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GAPI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', loadPickerModule, { once: true });
      existing.addEventListener(
        'error',
        () => {
          pickerLoadPromise = null;
          reject(new Error('Failed to load Google API script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GAPI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = loadPickerModule;
    script.onerror = () => {
      pickerLoadPromise = null;
      reject(new Error('Failed to load Google API script.'));
    };
    document.head.appendChild(script);
  });

  return pickerLoadPromise;
}

/**
 * Opens the Google Picker filtered strictly to Google Sheets so users can grant
 * per-file `drive.file` access to an existing spreadsheet (including Shared Drives).
 */
export async function openGoogleSheetsPicker(
  options: OpenGoogleSheetsPickerOptions
): Promise<PickedGoogleSheet | null> {
  const accessToken = String(options.accessToken || '').trim();
  if (!accessToken) {
    throw new Error('Connect Google Sheets first to open Google Picker.');
  }

  const picker = await loadGooglePickerApi();

  return new Promise<PickedGoogleSheet | null>((resolve) => {
    let settled = false;
    const finish = (value: PickedGoogleSheet | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const view = new picker.DocsView(picker.ViewId.SPREADSHEETS);
    view.setMimeTypes('application/vnd.google-apps.spreadsheet');
    if (typeof view.setIncludeFolders === 'function') {
      view.setIncludeFolders(true);
    }
    if (typeof view.setEnableDrives === 'function') {
      view.setEnableDrives(true);
    }

    const cleanFileIds = (options.fileIds || [])
      .map((id) => extractGoogleSpreadsheetId(id))
      .filter((id) => id.length >= 10);
    if (cleanFileIds.length > 0 && typeof view.setFileIds === 'function') {
      view.setFileIds(cleanFileIds.join(','));
    }

    const pickerOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
        : window.location.origin;

    const builder = new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setTitle(options.title || 'Select a Google Spreadsheet')
      .setCallback((data: any) => {
        if (data?.action === picker.Action.PICKED) {
          const doc = Array.isArray(data?.docs) ? data.docs[0] : null;
          if (!doc?.id) {
            finish(null);
            return;
          }
          const id = String(doc.id);
          finish({
            id,
            name: String(doc.name || 'Selected Spreadsheet'),
            url: String(doc.url || `https://docs.google.com/spreadsheets/d/${id}/edit`),
          });
        } else if (data?.action === picker.Action.CANCEL) {
          finish(null);
        }
      });

    if (options.appId && String(options.appId).trim()) {
      builder.setAppId(String(options.appId).trim());
    }
    if (options.developerKey && String(options.developerKey).trim()) {
      builder.setDeveloperKey(String(options.developerKey).trim());
    }

    const widget = builder.build();
    widget.setVisible(true);
  });
}
