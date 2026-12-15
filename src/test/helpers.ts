import { vi } from 'vitest';

export interface FakeDetail {
  keyPoints: string[];
  scenarios: { scenario: string; solution: string }[];
  commands: { description: string; command: string }[];
}

export function detailFor(id: string): FakeDetail {
  return {
    keyPoints: [`Overview of ${id}.`, `Key fact about ${id}.`],
    scenarios: [{ scenario: `Scenario for ${id}.`, solution: `Solution for ${id}.` }],
    commands: [{ description: `Command for ${id}`, command: `gcloud ${id} describe` }],
  };
}

/** Stub fetch for /data/details/<id>.json. Ids in `failing` return 404. */
export function stubDetailsFetch(failing: string[] = []) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const m = url.match(/\/data\/details\/([^/]+)\.json/);
    if (m && !failing.includes(m[1])) {
      return new Response(JSON.stringify(detailFor(m[1])), { status: 200 });
    }
    if (url.startsWith('/version.json')) {
      return new Response(JSON.stringify({ version: 'test' }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
