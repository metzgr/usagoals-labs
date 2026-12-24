import { z } from 'zod';

import { updateById } from './catalog';

const kind = z.enum(['agency', 'topic', 'strategy', 'goal', 'objective']);
const location = z.enum(['feed', 'explore', 'following', 'detail']);
const count = z.object({ count: z.int().nonnegative() });
const item = z.object({
  itemId: z.string(),
  position: z.int().positive(),
});
const follow = z.object({ kind, location });

// Runtime allowlist. Objects strip extra fields even when callers pass a
// wider typed variable, such as a search result with a raw query attached.
const schemas = {
  account_created: z.undefined(),
  signed_in: z.undefined(),
  signed_out: z.undefined(),
  account_updated: z.undefined(),
  account_removed: z.undefined(),
  onboarding_started: z.undefined(),
  onboarding_completed: count,
  onboarding_skipped: count,
  entity_followed: follow,
  entity_unfollowed: follow,
  feed_viewed: count,
  feed_item_impression: item,
  feed_item_opened: item,
  explore_searched: count,
  filter_applied: z.object({ location, kind: kind.or(z.literal('all')) }),
  source_opened: z.object({ location }),
};

type EventName = keyof typeof schemas;
type Payload<K extends EventName> = z.input<(typeof schemas)[K]>;
export type EventRecord = {
  version: 1;
  name: EventName;
  timestamp: string;
  sessionId: string;
  payload: Record<string, unknown>;
};

export interface AnalyticsProvider {
  track(event: EventRecord): void;
}

declare global {
  interface Window {
    __usaGoalsEvents?: EventRecord[];
  }
}

const inspector: AnalyticsProvider = {
  track(event) {
    const events = (window.__usaGoalsEvents ??= []);
    events.push(event);
    if (events.length > 100) events.splice(0, events.length - 100);
  },
};

let sessionId: string | undefined;

export function createTracker(lookup: typeof updateById) {
  return function track<K extends EventName>(
    name: K,
    ...[payload]: Payload<K> extends undefined ? [] : [Payload<K>]
  ) {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return;

    if (!Object.hasOwn(schemas, name)) return;
    const parsed = schemas[name].safeParse(payload);
    if (!parsed.success) return;
    if (parsed.data && 'itemId' in parsed.data && !lookup(parsed.data.itemId)) return;

    sessionId ??= crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
    inspector.track({
      version: 1,
      name,
      timestamp: new Date().toISOString(),
      sessionId,
      payload: parsed.data ?? {},
    });
    if (name === 'signed_out' || name === 'account_removed') sessionId = undefined;
  };
}

export const track = createTracker((id) => updateById(id));
