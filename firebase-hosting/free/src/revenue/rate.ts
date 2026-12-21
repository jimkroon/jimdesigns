import {percentageBasisPoints} from './core';

const key = (accountId: string) => `jimdesigns.revenue.rate.${accountId}`;

// Match the existing store without publishing its account ID in the bundle.
const berfume = '87efd7265420997c41695f9a460e1536cfa071ff553cf4dc65e1a29c6914235b';
export async function accountRate(accountId: string) {
  if (!accountId) throw new Error('Controleer de Klaviyo-koppeling. Het account ontbreekt.');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(accountId));
  const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return key === berfume ? {name: 'Berfume', basisPoints: 1700} : {name: '', basisPoints: 1900};
}

// Keep only the locally chosen percentage, never the report or invoice.
export function readRate(accountId: string, defaultBasisPoints = 1900) {
  try {
    const saved = accountId && localStorage.getItem(key(accountId));
    if (saved) {
      percentageBasisPoints(saved);
      return saved;
    }
  } catch { /* Invalid or unavailable local storage. */ }
  return (defaultBasisPoints / 100).toLocaleString('nl-NL');
}

export function rememberRate(accountId: string, value: string) {
  if (!accountId) return false;
  try {
    percentageBasisPoints(value);
    localStorage.setItem(key(accountId), value.trim());
    return true;
  } catch { return false; }
}
