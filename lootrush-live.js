// LootRush live player counts.
// Every game page loads this with  <script type="module" src="/lootrush-live.js" data-game="slug"></script>
// Each open tab joins one Supabase Realtime presence channel, saying which game it is on
// and whether the tab is in view. Nothing personal is sent; a tab gets a random id that is
// never stored. The admin page (/admin/) reads the same channel and counts.
//
// Fill these in from Supabase: Project Settings -> API (Project URL, publishable key).
// Both are designed to be public. Leave empty and nothing is loaded or sent.
export const LIVE = {
  url: 'https://xrhuqlmtjbletqwvrzep.supabase.co',
  key: 'sb_publishable_zZ-h5c3UPRdmHJFhbFUyLw_iexE97pG',
};

export const CHANNEL = 'lootrush-live';
export const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const tag = document.querySelector('script[src*="lootrush-live.js"][data-game]');
if (LIVE.url && LIVE.key && tag) start(tag.dataset.game).catch(() => {});

async function start(game) {
  const { createClient } = await import(SUPABASE_CDN);
  const sb = createClient(LIVE.url, LIVE.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
  const ch = sb.channel(CHANNEL, { config: { presence: { key: id } } });
  const state = () => ({ game, active: !document.hidden, embedded: window.top !== window });
  ch.subscribe(async status => { if (status === 'SUBSCRIBED') await ch.track(state()); });
  document.addEventListener('visibilitychange', () => { ch.track(state()).catch(() => {}); });
  addEventListener('pagehide', () => { ch.untrack().catch(() => {}); });
}
