'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { Loader } from '@/components/loader';

/**
 * Where a signed-in visitor actually belongs.
 *
 * Its own route rather than logic on `/` so the marketing page can be served as
 * static HTML: a page that decides where to send you cannot also be the page a
 * crawler reads. Renders nothing — it exists to redirect.
 *
 * A first visit gets a workspace made for it, named after the person, without
 * being asked. Somebody with no assistant yet is taken first to connecting the
 * apps they will talk to it in, then to building the team: a page of empty
 * panels would only be a longer route to the same buttons. Anyone with
 * assistants lands on them.
 *
 * `?to=` names a page inside the workspace instead, so a link can be given
 * out before the workspace id is known: /go?to=admin opens the admin
 * dashboard of whichever workspace the person belongs to.
 */

/** Pages a link may ask for by name. Anything else lands on the default. */
const DESTINATIONS: ReadonlySet<string> = new Set(['admin', 'settings', 'models', 'approvals', 'agents', 'billing']);

export default function Dispatch() {
  const router = useRouter();

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('to') ?? '';
    const destination = DESTINATIONS.has(asked) ? asked : undefined;
    api.get<{ items: { id: string }[] }>('/api/workspaces')
      .then(async (result) => {
        const existing = result.items[0];
        if (existing !== undefined) return existing.id;
        const created = await api.post<{ id: string }>('/api/workspaces', {});
        return created.id;
      })
      .then(async (workspaceId) => {
        if (destination !== undefined) {
          router.replace(`/w/${workspaceId}/${destination}`);
          return;
        }
        const agents = await api.get<{ items: unknown[] }>(`/api/workspaces/${workspaceId}/agents`)
          .then((r) => r.items.length)
          .catch(() => 0);
        // Nobody yet: connecting Telegram, WhatsApp and the rest comes first,
        // then the team.
        router.replace(agents === 0 ? `/w/${workspaceId}/connect` : `/w/${workspaceId}/agents`);
      })
      .catch((caught: unknown) => {
        router.replace(caught instanceof ApiError && caught.status === 401 ? '/signin' : '/');
      });
  }, [router]);

  return <div className="centered"><Loader label="Opening your workspace" /></div>;
}
