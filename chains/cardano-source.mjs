// Which Cardano data service to ask. Koios (free, no key) first; when it is busy (rate limit, 5xx, timeout) and a
// Blockfrost or Demeter key is set, that service answers instead, and Koios is left alone for a while so it can recover.
// Shared by the payment watcher and the wallet Pay button, so both back off together.
const KOIOS = { mainnet: 'https://api.koios.rest/api/v1', testnet: 'https://preprod.koios.rest/api/v1' };
const BLOCKFROST = { mainnet: 'https://cardano-mainnet.blockfrost.io/api/v0', testnet: 'https://cardano-preprod.blockfrost.io/api/v0' };
// Demeter (TxPipe) answers the same questions in the same way; Blockfrost itself closes on 31 January 2027.
const DEMETER = { mainnet: 'https://cardano-mainnet.blockfrost-m1.dmtr.host/api/v0', testnet: 'https://cardano-preprod.blockfrost-m1.dmtr.host/api/v0' };
const DEMETER_GAP = 230;   // milliseconds between two questions: its free plan allows 5 a second
/** Which service a saved key belongs to: Demeter's keys start with "blockfrost1", Blockfrost's own with the network's name. */
export const serviceOf = (key) => (/^blockfrost1/.test(String(key || '')) ? 'Demeter' : 'Blockfrost');
export const serviceUrl = (key, network) => (serviceOf(key) === 'Demeter' ? DEMETER : BLOCKFROST)[network];
const PAUSE_429 = 15 * 60, PAUSE_ERR = 3 * 60;   // seconds Koios is left alone after a refusal / an error
const HEAVY_FOR = 6 * 3600;   // seconds a question that was too big for Koios goes straight to the second service

export const busy = (e) => /answered (429|5\d\d)|timeout|aborted|fetch failed|ECONN|ETIMEDOUT|network/i.test(String(e?.message || e));

export function createCardanoSource({ network = 'mainnet', fetchJson, blockfrostKey = '', koios = KOIOS[network], log = console.log, clock = () => Date.now() / 1000, gap = DEMETER_GAP }) {
  const bfKey = () => (typeof blockfrostKey === 'function' ? blockfrostKey() : blockfrostKey) || '';
  let pausedUntil = 0, last = 'koios', switches = 0;
  const koiosPaused = () => clock() < pausedUntil;
  const k = (path, body, query = '') => fetchJson(koios + path + query, body);
  let nextAt = 0;
  async function bf(path) {
    const key = bfKey();
    if (gap && serviceOf(key) === 'Demeter') {   // wait for our turn, also when several payments ask at once
      const t = Date.now(), at = Math.max(t, nextAt);
      nextAt = at + gap;
      if (at > t) await new Promise((r) => setTimeout(r, at - t));
    }
    return fetchJson(serviceUrl(key, network) + path, undefined, { project_id: key });
  }

  /** Ask Koios, or Blockfrost when Koios is busy. */
  async function pick(viaKoios, viaBlockfrost) {
    if (!(koiosPaused() && bfKey())) {
      try { const r = await viaKoios(); last = 'koios'; return r; } catch (e) {
        if (!bfKey() || !busy(e)) throw e;
        const pause = /answered 429/.test(e.message) ? PAUSE_429 : PAUSE_ERR;
        if (!koiosPaused()) { switches++; log(`cardano: Koios busy (${e.message}); using ${serviceOf(bfKey())} for ${pause / 60} min`); }
        pausedUntil = clock() + pause;
      }
    }
    const r = await viaBlockfrost(); last = 'blockfrost'; return r;
  }
  /**
   * A question that may simply be too big for Koios (all pools of a very busy token): when it times out, that says nothing
   * about Koios itself, so payments keep being read there. Only this question goes to the second service for some hours.
   */
  const heavy = new Map();   // question -> until when
  async function pickHeavy(id, viaKoios, viaBlockfrost) {
    if (!bfKey()) return viaKoios();
    if (!koiosPaused() && !(clock() < (heavy.get(id) || 0))) {
      try { const r = await viaKoios(); heavy.delete(id); return r; } catch (e) {
        if (!busy(e)) throw e;
        if (/answered 5\d\d|timeout|aborted|ETIMEDOUT/i.test(String(e?.message || e))) {
          heavy.set(id, clock() + HEAVY_FOR);
          log(`cardano: Koios is too slow for ${id} (${e.message}); asking ${serviceOf(bfKey())} for it for ${HEAVY_FOR / 3600} hours, payments stay on Koios`);
        } else if (/answered 429/.test(e.message)) {   // over the daily or per-second limit: that does concern everything
          switches++; pausedUntil = clock() + PAUSE_429;
          log(`cardano: Koios busy (${e.message}); using ${serviceOf(bfKey())} for ${PAUSE_429 / 60} min`);
        }
      }
    }
    return viaBlockfrost();
  }
  return {
    koios: k, blockfrost: bf, pick, pickHeavy, bfKey, koiosPaused,
    get blockfrostUrl() { return serviceUrl(bfKey(), network); }, koiosUrl: koios,
    status: () => ({ using: last, koios_paused: koiosPaused(), blockfrost: Boolean(bfKey()), service: bfKey() ? serviceOf(bfKey()) : null, switches }),
  };
}
