/// <reference types="node" />
'use node';
// Live Activity pushes straight to APNs (HTTP/2, which fetch can't do). Needs APNS_KEY (the .p8 text), APNS_KEY_ID and APNS_TEAM_ID on Convex;
// APNS_ENV=production for TestFlight / ad-hoc builds (a dev-client build is "sandbox", the default). Without them everything falls back to a normal push.
import { createPrivateKey, sign } from 'node:crypto';
import { connect } from 'node:http2';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalAction } from './_generated/server';

const BUNDLE = 'com.kaalaaadmi.twogether';
const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

let jwt: { at: number; value: string } | undefined;
// ponytail: cached per warm container (APNs rejects a new token more than once per 20 min); a cold container just signs a new one
function token(): string | null {
  const { APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID } = process.env;
  if (!APNS_KEY || !APNS_KEY_ID || !APNS_TEAM_ID) return null;
  if (jwt && Date.now() - jwt.at < 40 * 60_000) return jwt.value;
  const head = b64(JSON.stringify({ alg: 'ES256', kid: APNS_KEY_ID }));
  const body = b64(JSON.stringify({ iss: APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) }));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: createPrivateKey(APNS_KEY.replace(/\\n/g, '\n')), dsaEncoding: 'ieee-p1363' });
  jwt = { at: Date.now(), value: `${head}.${body}.${b64(sig)}` };
  return jwt.value;
}

function post(device: string, priority: 5 | 10, payload: object): Promise<{ status: number; reason?: string }> {
  const bearer = token();
  if (!bearer) return Promise.resolve({ status: 0, reason: 'APNs is not configured' });
  return new Promise((resolve, reject) => {
    const c = connect(process.env.APNS_ENV === 'production' ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com');
    const fail = (e: Error) => { c.destroy(); reject(e); };
    c.setTimeout(10_000, () => fail(new Error('APNs timed out')));
    c.on('error', fail);
    const r = c.request({
      ':method': 'POST', ':path': `/3/device/${device}`, authorization: `bearer ${bearer}`,
      'apns-topic': `${BUNDLE}.push-type.liveactivity`, 'apns-push-type': 'liveactivity', 'apns-priority': String(priority),
    });
    let status = 0, text = '';
    r.on('response', (h) => { status = Number(h[':status']); });
    r.setEncoding('utf8');
    r.on('data', (d) => { text += d; });
    r.on('end', () => { c.close(); let reason: string | undefined; try { reason = JSON.parse(text).reason; } catch { /* empty body = accepted */ } resolve({ status, reason }); });
    r.on('error', fail);
    r.end(JSON.stringify(payload));
  });
}

const state = (props: object) => ({ name: 'LiveShare', props: JSON.stringify(props) });
const now = () => Math.floor(Date.now() / 1000);
const dead = (r: { status: number; reason?: string }) => r.status === 410 || r.reason === 'BadDeviceToken' || r.reason === 'Unregistered';

/** Tells the watcher. On iOS 17.2+ with APNs set up, the Live Activity starts by itself (its alert is the notification); otherwise a normal push. */
export const started = internalAction({
  args: { id: v.id('liveSessions') },
  handler: async (ctx, { id }): Promise<void> => {
    const w = await ctx.runQuery(internal.live.watch, { id });
    if (!w) return;
    const name = await ctx.runQuery(internal.push.label, { fromId: w.fromId, toId: w.toId });
    const onWay = w.session.mode === 'onMyWay';
    const title = onWay ? `${name} is on the way${w.props.dest ? ` to ${w.props.dest}` : ''}` : `${name} is sharing their location live`;
    if (!(await ctx.runQuery(internal.push.wants, { userId: w.toId, pref: 'onway' }))) return;
    if (onWay && w.startToken && w.deviceId) {
      try {
        const r = await post(w.startToken, 10, {
          aps: {
            timestamp: now(), event: 'start', 'attributes-type': 'LiveActivityAttributes', attributes: {}, 'input-push-token': 1,
            'content-state': state({ ...w.props, name }), alert: { title },
          },
        });
        if (r.status === 200) return;
        if (dead(r)) await ctx.runMutation(internal.live.dropToken, { deviceId: w.deviceId, which: 'start' });
      } catch {
        // ponytail: APNs unreachable: the normal push below still tells her
      }
    }
    await ctx.runAction(internal.push.send, { toId: w.toId, title, channelId: 'default', pref: 'onway' });
  },
});

/** New distance / ETA for a running Live Activity. Only possible once the watcher's phone has reported the activity's token (it does when the app is opened). */
export const update = internalAction({
  args: { id: v.id('liveSessions') },
  handler: async (ctx, { id }): Promise<void> => {
    const w = await ctx.runQuery(internal.live.watch, { id });
    if (!w?.activityToken || !w.deviceId) return;
    const name = await ctx.runQuery(internal.push.label, { fromId: w.fromId, toId: w.toId });
    try {
      const r = await post(w.activityToken, 5, { aps: { timestamp: now(), event: 'update', 'content-state': state({ ...w.props, name }) } });
      if (dead(r)) await ctx.runMutation(internal.live.dropToken, { deviceId: w.deviceId, which: 'activity' });
    } catch {
      // ponytail: skipped; the next upload sends a fresh one
    }
  },
});

/** Arrived: the card says so for five minutes. Stopped or timed out: it goes away at once. */
export const ended = internalAction({
  args: { id: v.id('liveSessions') },
  handler: async (ctx, { id }): Promise<void> => {
    const w = await ctx.runQuery(internal.live.watch, { id });
    if (!w?.activityToken) return;
    const name = await ctx.runQuery(internal.push.label, { fromId: w.fromId, toId: w.toId });
    const arrivedNow = w.session.etaMin === 0;
    try {
      await post(w.activityToken, 10, {
        aps: {
          timestamp: now(), event: 'end', 'dismissal-date': now() + (arrivedNow ? 300 : 0),
          'content-state': state({ ...w.props, name, etaMin: arrivedNow ? 0 : w.props.etaMin }),
        },
      });
    } catch {
      // ponytail: if this fails the card stays until the watcher opens the app, which ends it
    }
    await ctx.runMutation(internal.live.dropToken, { deviceId: w.deviceId as Id<'devices'>, which: 'activity' });
  },
});
