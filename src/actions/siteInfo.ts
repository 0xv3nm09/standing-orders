/**
 * Site base URL. The UI passes its own context value when it can; the
 * server-side fallback asks Jira for serverInfo so seed evidence links and
 * capture evidence links are absolute URLs either way.
 */
import api, { assumeTrustedRoute } from '@forge/api';

let cached: string | null = null;

export async function getSiteBaseUrl(passthrough?: string): Promise<string> {
  const trimmed = passthrough?.trim().replace(/\/$/, '');
  if (trimmed) return trimmed;
  if (cached) return cached;
  try {
    const res = await api.asApp().requestJira(assumeTrustedRoute('/rest/api/3/serverInfo'));
    if (res.ok) {
      const body = (await res.json()) as { baseUrl?: string };
      if (body.baseUrl) {
        cached = body.baseUrl.replace(/\/$/, '');
        return cached;
      }
    }
  } catch {
    // Fall through to the empty-string contract.
  }
  return '';
}
