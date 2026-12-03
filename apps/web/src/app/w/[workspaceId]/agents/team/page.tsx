'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePlan } from '@/lib/client/use-plan';
import { CORE_ROLE_IDS, ROLES } from '@salvations/catalog';
import { api, ws } from '@/lib/client/api';
import { BrandMark, Icon, Tile } from '@/components/ui';

/**
 * Starting with a team.
 *
 * Tick the jobs, press once. Each becomes an assistant with its role written
 * in and its routines ready, all filed under Team. The five most businesses
 * want are ticked already.
 */
export default function TeamPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = use(params);
  const router = useRouter();
  const plan = usePlan(workspaceId);
  // Nothing granted yet: the plan page first, and back here once it is.
  useEffect(() => {
    if (plan !== undefined && !plan.active) router.replace(`/w/${workspaceId}/billing?then=team`);
  }, [plan, router, workspaceId]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(CORE_ROLE_IDS));
  // Roles already on the team (the general manager the connect step made, say),
  // known by the name a role gives its assistant: shown, never made twice.
  const [have, setHave] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    void api.get<{ items: { name: string }[] }>(`${ws(workspaceId)}/agents`).then((r) => {
      const names = new Set(r.items.map((a) => a.name));
      const present = new Set(ROLES.filter((role) => names.has(role.assistantName)).map((role) => role.id));
      setHave(present);
      setChosen((current) => new Set([...current].filter((id) => !present.has(id))));
    }).catch(() => undefined);
  }, [workspaceId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const toggle = (id: string) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <div className="wizard">
      <div className="wizard-bar">
        <BrandMark wordmark={false} />
        <span />
        <button className="ghost" type="button" aria-label="Back to the workspace" onClick={() => router.push(`/w/${workspaceId}/agents`)}>
          <Icon name="exit" size={17} />
        </button>
      </div>
      <div className="wizard-body wide">
        <div className="wizard-head">
          <Tile name="agent" large />
          <div>
            <h2>Start with a team</h2>
            <p>
              Each one is an assistant with a job: what it looks after, what it does on its own, and how
              to start talking to it. They all share what the workspace knows. Untick what you do not need.
            </p>
          </div>
        </div>
        {error !== undefined && <p className="error">{error}</p>}

        <div className="role-grid">
          {ROLES.map((role) => {
            const already = have.has(role.id);
            const on = already || chosen.has(role.id);
            return (
              <button
                key={role.id} type="button" className={on ? 'role-card on' : 'role-card'}
                aria-pressed={on} disabled={already} title={already ? 'Already on your team' : undefined}
                onClick={() => toggle(role.id)}
              >
                <span className="role-swatch" style={{ background: role.color }} aria-hidden />
                <span className="role-name">{role.name}</span>
                <span className="role-summary">{already ? 'Already on your team.' : role.summary}</span>
                <span className="role-tick" aria-hidden><Icon name="check" size={13} /></span>
              </button>
            );
          })}
        </div>

        <div className="wizard-foot">
          <span className="faint">{chosen.size} {chosen.size === 1 ? 'assistant' : 'assistants'}. Each comes with suggested routines, switched off: turn on the ones you want on its Routine tab.</span>
          {chosen.size === 0 && have.size > 0 ? (
            <button className="primary" type="button" onClick={() => router.push(`/w/${workspaceId}/agents`)}>
              Just this one for now <Icon name="arrow" size={15} />
            </button>
          ) : (
          <button
            className="primary" type="button" disabled={busy || chosen.size === 0}
            onClick={async () => {
              setBusy(true); setError(undefined);
              try {
                await api.post(`${ws(workspaceId)}/agents/team`, { roleIds: [...chosen] });
                router.push(`/w/${workspaceId}/agents`);
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : 'Could not create the team.');
                setBusy(false);
              }
            }}
          >
            {busy ? 'Creating…' : `Create ${chosen.size === 1 ? 'this assistant' : `these ${chosen.size}`}`} <Icon name="arrow" size={15} />
          </button>
          )}
        </div>
      </div>
    </div>
  );
}
