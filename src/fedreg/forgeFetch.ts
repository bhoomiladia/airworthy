/**
 * Federal Register requests from Forge. The Federal Register answers HTTP 429 to full-text requests without a
 * descriptive User-Agent, so every request names the app (no personal or site details).
 */
import { fetch } from '@forge/api';
import type { FetchFn } from './client';

export const FEDREG_USER_AGENT = 'Airworthy/1.0 (Atlassian Forge app; FAA airworthiness directive tracking)';

export const fedRegFetch: FetchFn = (url) => fetch(url, { headers: { 'User-Agent': FEDREG_USER_AGENT, Accept: 'application/json, text/plain, text/html' } });
