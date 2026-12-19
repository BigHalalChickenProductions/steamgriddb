import { call, fetchNoCors } from '@decky/api';

/*
  Shattered Grid updates itself from its own GitHub releases (BigHalalChickenProductions/steamgriddb), never from
  SteamGridDB's plugin or the Decky store: the latest release is compared with the installed version and, when newer,
  handed to Decky's own installer (it asks to confirm, downloads, installs and reloads). Only the release's public
  metadata is read from api.github.com.
*/

export const PLUGIN_NAME = 'Shattered Grid';
const RELEASES_URL = 'https://api.github.com/repos/BigHalalChickenProductions/steamgriddb/releases/latest';
const ASSET_NAME = 'shattered-grid.zip';
/** Decky's install type for an update of an installed plugin. */
const INSTALL_TYPE_UPDATE = 2;

export type Release = { version: string; url: string; sha256: string };
export type UpdateState =
  | { status: 'upToDate'; current: string }
  | { status: 'available'; current: string; release: Release }
  | { status: 'error'; current: string | null };

const parse = (v: string): number[] | null => {
  const core = String(v ?? '').trim().replace(/^v/i, '').split(/[-+]/)[0];
  return /^\d+(\.\d+){0,3}$/.test(core) ? core.split('.').map(Number) : null;
};

export const isNewer = (latest: string, current: string): boolean => {
  const a = parse(latest);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
};

const pickRelease = (json: any): Release | null => {
  if (!json || json.draft || json.prerelease || typeof json.tag_name !== 'string' || !parse(json.tag_name)) return null;
  const zip = (Array.isArray(json.assets) ? json.assets : []).find((a: any) => a?.name === ASSET_NAME);
  const url = zip?.browser_download_url;
  if (typeof url !== 'string' || !url.startsWith('https://')) return null;
  const digest = typeof zip?.digest === 'string' ? zip.digest : '';
  const sha256 = /^sha256:[0-9a-f]{64}$/i.test(digest) ? digest.slice(7).toLowerCase() : '';
  return { version: json.tag_name.trim().replace(/^v/i, ''), url, sha256 };
};

export const currentVersion = async (): Promise<string | null> => {
  try {
    const v = await call<[], string>('get_version');
    return parse(v) ? v.trim().replace(/^v/i, '') : null;
  } catch {
    return null;
  }
};

/** The installed version against the latest release. Never throws. */
export const checkForUpdate = async (): Promise<UpdateState> => {
  const current = await currentVersion();
  if (!current) return { status: 'error', current: null };
  try {
    const res = await fetchNoCors(RELEASES_URL, { method: 'GET', headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return { status: 'error', current };
    const release = pickRelease(await res.json());
    if (!release) return { status: 'error', current };
    return isNewer(release.version, current) ? { status: 'available', current, release } : { status: 'upToDate', current };
  } catch {
    return { status: 'error', current };
  }
};

/** Hands the release to Decky's installer. False if Decky's router isn't there or the call fails. */
export const installUpdate = async (release: Release): Promise<boolean> => {
  const backend = (window as any).DeckyBackend;
  try {
    if (!backend?.call) return false;
    await backend.call('utilities/install_plugin', release.url, PLUGIN_NAME, release.version, release.sha256, INSTALL_TYPE_UPDATE);
    return true;
  } catch (error) {
    console.warn('[Shattered Grid] update install failed', error);
    return false;
  }
};
