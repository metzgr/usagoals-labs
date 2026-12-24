# USA Goals event guide

Run `pnpm dev`, create a demo account, open a feed item and inspect `window.__usaGoalsEvents` in that tab's console. The [tracker](../apps/web/lib/analytics.ts) keeps the last 100 events in memory until reload. It sends nothing over the network and runs only in development browsers.

## Event dictionary

Each record contains `version` (1), `name`, an ISO `timestamp`, `sessionId` and `payload`. The random session ID rotates on reload, sign-out or account removal. Runtime schemas strip extra fields and discard invalid payloads.

| Event | Payload and meaning |
| --- | --- |
| `account_created`, `signed_in`, `signed_out`, `account_updated`, `account_removed` | Empty. A local account action succeeded. |
| `onboarding_started` | Empty. The interests screen opened. |
| `onboarding_completed`, `onboarding_skipped` | `count` of saved follows. Keep skips separate from completions. |
| `entity_followed`, `entity_unfollowed` | `kind` of target and `location` of the action. Onboarding saves one total instead. |
| `feed_viewed` | `count` of matching updates, including zero. |
| `feed_item_impression` | Public update `itemId` and one-based `position`. Count once per update per feed visit after at least half the card stays in view for one second. |
| `feed_item_opened` | Public update `itemId` and one-based `position` when the user opens the item. |
| `explore_searched` | `count` of search results. |
| `filter_applied` | `location` and selected `kind` or `all`. |
| `source_opened` | `location` of a source link click. |

`kind` is one of `agency`, `topic`, `strategy`, `goal` or `objective`. `location` is one of `feed`, `explore`, `following` or `detail`. Counts must be nonnegative integers. The tracker accepts only update IDs found in the catalog.

## Before collecting real events

- Review purpose, notice, retention and access before wiring a production `AnalyticsProvider`. Keep the allowlist at the collection boundary. Exclude names, email addresses, account IDs, agency affiliation, follow lists, free text, search terms and URLs. Session and update IDs together can reveal interests. Drop both when aggregate counts suffice.
- Disable automatic page capture, session replay and identity enrichment. Check server logs and referrer handling separately. Bump the event version when semantics change and test invalid payloads, extra fields, duplicate renders and the production default.

## Suggested metrics

- Track the share of searches with zero results and the share of feed views with no matches.
- Measure onboarding choices as completions divided by completions plus skips. This excludes abandoned sessions.
- For feed engagement, count the share of impressions that lead to an open in the same visit. Count quick opens before the visibility threshold separately.

Deduplicate locally. Leave rates undefined when the denominator is zero. The current buffer cannot measure unique employees or retention.

## Future product measures

| Question | Definition for a live pilot |
| --- | --- |
| Activation | Share of new account sessions that save at least one follow and open a nonempty feed. Exclude sample profiles. |
| Time to first useful interaction | Median elapsed time from account creation to the first update or source opened. Report the share of sessions with no open alongside it. |
| Discovery to follow | Share of Explore visits with a successful follow. Add a dedicated Explore visit event before measuring this, since a visit may have no search. |
| Retention | Share of activated users who open the feed again in the next seven days. Compute only after approving a cross-session measurement design, with an aggregate cohort output. |

The prototype buffer is for validating event behavior. It includes activity from the sample feed and resets on refresh. Keep demo traffic separate from any live pilot.
