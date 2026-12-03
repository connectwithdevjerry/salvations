'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ws } from '@/lib/client/api';
import { usePlan } from '@/lib/client/use-plan';
import { BrandMark, Icon, Tile } from '@/components/ui';
import { WAYS, WayCards, type TalkWay } from '@/components/ways-to-talk';
import { ChannelSetupFor } from '@/components/integrations-tab';

/**
 * The first step after signing up: where you will talk to your assistant.
 *
 * Telegram, WhatsApp and the rest, one press each where the deployment has
 * its own bot or app. A connection belongs to an assistant, so the first
 * platform picked makes one, the General manager, who runs the day and hands
 * work to the rest of the team; that is the only assistant made without
 * being chosen. Skippable: the team comes next either way.
 */

interface Agent { id: string; name: string }
interface Channel { channel: string; agentId: string; status: string }

/** The role that answers on the first platform connected. */
const FIRST_ROLE = 'manager';

const CHANNEL_WAYS = WAYS.filter((way) => way.entry !== undefined);

export default function ConnectPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = use(params);
  const router = useRouter();
  const plan = usePlan(workspaceId);
  const [agent, setAgent] = useState<Agent>();
  const [picked, setPicked] = useState<TalkWay>();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  // Nothing granted yet: the plan page first (the free trial), and back here.
  useEffect(() => {
    if (plan !== undefined && !plan.active) router.replace(`/w/${workspaceId}/billing?then=connect`);
  }, [plan, router, workspaceId]);

  useEffect(() => {
    void api.get<{ items: Agent[] }>(`${ws(workspaceId)}/agents`)
      .then((r) => { if (r.items[0] !== undefined) setAgent(r.items[0]); })
      .catch(() => undefined);
  }, [workspaceId]);

  const reloadChannels = useCallback(() => {
    void api.get<{ items: Channel[] }>(`${ws(workspaceId)}/channels`)
      .then((r) => setChannels(r.items)).catch(() => undefined);
  }, [workspaceId]);
  useEffect(() => { reloadChannels(); }, [reloadChannels]);

  /** The assistant a connection belongs to: the one already here, or the General manager, made now. */
  async function assistant(): Promise<Agent> {
    if (agent !== undefined) return agent;
    const made = await api.post<{ items: Agent[] }>(`${ws(workspaceId)}/agents/team`, { roleIds: [FIRST_ROLE] });
    const first = made.items[0];
    if (first === undefined) throw new Error('Could not make the assistant.');
    setAgent(first);
    return first;
  }

  async function pick(way: TalkWay) {
    setError(undefined);
    setBusy(true);
    try {
      await assistant();
      setPicked(way);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start that.');
    } finally {
      setBusy(false);
    }
  }

  const connected = (way: TalkWay) =>
    channels.some((c) => c.channel === way.id && c.status === 'connected' && (agent === undefined || c.agentId === agent.id));
  const anyConnected = CHANNEL_WAYS.some(connected);
  const next = () => router.push(`/w/${workspaceId}/agents/team`);

  return (
    <div className="wizard">
      <div className="wizard-bar">
        <BrandMark wordmark={false} />
        <span className="faint">Step 1 of 2</span>
        <button className="ghost" type="button" onClick={next}>Skip for now</button>
      </div>
      <div className="wizard-body wide">
        <div className="wizard-head">
          <Tile name="chat" large />
          <div>
            <h2>Where do you want to talk to your assistant?</h2>
            <p>
              Connect the apps you already use, and message your assistant there like a teammate.
              {agent === undefined
                ? ' Your first assistant, a general manager who runs the day and hands work to the rest of the team, answers there.'
                : ` ${agent.name} answers there.`}
              {' '}You can add more apps, and more assistants, at any time.
            </p>
          </div>
        </div>
        {error !== undefined && <p className="error">{error}</p>}

        <WayCards
          ways={CHANNEL_WAYS}
          selected={picked?.id}
          statusOf={(way) => (connected(way) ? 'Connected' : undefined)}
          onPick={(way) => { if (!busy) void pick(way); }}
        />

        {busy && <p className="muted">Getting your assistant ready…</p>}
        {picked?.entry !== undefined && agent !== undefined && (
          <div className="card" style={{ marginTop: 16 }}>
            <ChannelSetupFor workspaceId={workspaceId} agentId={agent.id} entry={picked.entry} onChanged={reloadChannels} />
          </div>
        )}

        <div className="wizard-foot">
          <span className="faint">
            {anyConnected ? 'Connected. Next, choose the rest of your team.' : 'Next, you choose the rest of your team.'}
          </span>
          <button className="primary" type="button" onClick={next}>
            {anyConnected ? 'Continue' : 'Skip for now'} <Icon name="arrow" size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
