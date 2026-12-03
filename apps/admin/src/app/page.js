'use client';

import { useEffect, useState } from 'react';
import { copy } from './copy';

const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');

async function api(path, token, { body, signal } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, signal,
  });
  const reply = await response.json();
  if (!response.ok) throw new Error(reply.error?.code || String(response.status));
  return reply;
}

function Source({ version, token, text }) {
  const [source, setSource] = useState(null);
  const [error, setError] = useState(null);
  const id = version?.source_id;
  const revision = version?.source_revision;
  useEffect(() => {
    if (!id || !revision) return;
    const controller = new AbortController();
    api(`/sources/${id}/revisions/${revision}`, token, { signal: controller.signal })
      .then(({ data }) => setSource(data.snapshot))
      .catch((e) => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id, revision, token]);

  return <div className="source">
    <strong>{text.source}</strong>
    {!id || !revision ? <p>{text.noSource}</p> : <>
      <p>{text.version} {revision} · {source?.title || id}</p>
      {source?.url && <p className="wrap">{source.url}</p>}
      {error && <p role="alert">{text.sourceUnavailable} ({error})</p>}
    </>}
  </div>;
}

const fields = ['schema_version', 'content', 'plain_text', 'context_snapshot', 'source_id', 'source_revision'];
const stringify = (value) => JSON.stringify(value ?? null, null, 2);

function RecordDetail({ id, session, text, onUpdated }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const token = session.access_token;
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all(['/records/' + id, `/records/${id}/versions`, `/records/${id}/reviews`]
      .map((path) => api(path, token, options)))
      .then(([record, versions, reviews]) => setData({ record: record.data, versions: versions.data, reviews: reviews.data }))
      .catch((e) => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id, token, refresh]);
  const current = data?.record.current_version;
  const previous = data?.versions.find((v) => v.id === selected) || data?.versions.find((v) => v.id !== current?.id);
  const pending = data?.reviews.find((r) => r.status === 'pending' && r.record_version_id === current?.id);
  const aligned = data?.versions.some((version) => version.is_current && version.id === current?.id);
  const canSubmit = aligned && ['admin', 'editor'].includes(session.user.role) && data.record.status === 'draft';
  const canDecide = aligned && pending && ['admin', 'reviewer'].includes(session.user.role);
  async function act(decision) {
    setSaving(true);
    setError(null);
    setMessage(false);
    try {
      const path = decision ? `/records/${id}/reviews/${pending.id}/decision` : `/records/${id}/submit-review`;
      await api(path, token, { body: decision ? { decision, note } : { expected_version_id: current.id, note } });
      setNote('');
      setMessage(true);
      onUpdated(id);
    } catch (e) {
      setError(e.message);
    } finally {
      setData(null);
      setRefresh((n) => n + 1);
      setSaving(false);
    }
  }
  return <section className="panel detail" aria-busy={!data && !error}>
    {error && <p role="alert">{text.failed} ({error})</p>}
    {message && <p role="status">{text.saved}</p>}
    {!data ? (!error && <p>{text.busy}</p>) : <>
      <h2>{data.record.title || id}</h2>
      <p className="badge">{text[data.record.status] || data.record.status}</p>
      {current && <>
        <Source key={current.id} version={current} token={token} text={text} />
        {previous && <label>{text.compare} <select value={previous.id} onChange={(event) => setSelected(event.target.value)}>
          {data.versions.filter((v) => v.id !== current.id).map((v) => <option key={v.id} value={v.id}>{text.version} {v.version_number}</option>)}
        </select></label>}
        {previous && <Source key={previous.id} version={previous} token={token} text={text} />}
        <h3>{text.changes}</h3>
        {previous && fields.every((field) => stringify(previous[field]) === stringify(current[field])) && <p>{text.unchanged}</p>}
        {fields.filter((field) => !previous || stringify(previous[field]) !== stringify(current[field])).map((field) =>
          <div className="comparison" key={field}>
            <div className="field-name">{text.fields[fields.indexOf(field)]}</div>
            {previous && <div><small>{text.earlier} · {previous.version_number}</small><pre>{stringify(previous[field])}</pre></div>}
            <div><small>{text.current} · {current.version_number}</small><pre>{stringify(current[field])}</pre></div>
          </div>
        )}
      </>}
      <h3>{text.review}</h3>
      {data.reviews.length ? <ul className="history">{data.reviews.map((r) => <li key={r.id}>
        {text[r.status] || r.status} · {text.version} {data.versions.find((v) => v.id === r.record_version_id)?.version_number ?? r.record_version_id}
        {r.decision_note && <span> · {r.decision_note}</span>}
      </li>)}</ul> : <p>{text.noReviews}</p>}
      {(canSubmit || canDecide) && <div className="review-actions">
        <label>{text.note}<textarea maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} /></label>
        <div className="row">
          {canSubmit && <button disabled={saving} onClick={() => act()}>{text.submit}</button>}
          {canDecide && <>
            <button disabled={saving} onClick={() => act('approved')}>{text.approve}</button>
            <button className="secondary" disabled={saving} onClick={() => act('changes_requested')}>{text.requestChanges}</button>
            <button className="secondary" disabled={saving} onClick={() => act('rejected')}>{text.reject}</button>
          </>}
        </div>
      </div>}
    </>}
  </section>;
}

function Workspace({ session, text }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('candidate');
  const [result, setResult] = useState(null);
  const [active, setActive] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function search(event, more = false) {
    event.preventDefault();
    const params = new URLSearchParams(more ? result.params : { q: query.trim(), mode, kind: 'record' });
    const criteria = new URLSearchParams(params);
    if (more) params.set('cursor', result.cursor);
    setBusy(true);
    setError(null);
    if (!more) { setResult(null); setActive(null); }
    try {
      const reply = await api('/search?' + params, session.access_token);
      setResult({ rows: [...(more ? result.rows : []), ...reply.data], cursor: reply.meta.next_cursor, params: criteria });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <>
    <form className="toolbar" onSubmit={search}>
      <input aria-label={text.query} placeholder={text.query} value={query} required maxLength={200} onChange={(e) => setQuery(e.target.value)} />
      <select aria-label={text.mode} value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="candidate">{text.candidate}</option><option value="confirmed">{text.confirmed}</option>
      </select>
      <button disabled={busy}>{text.search}</button>
    </form>
    {error && <p role="alert">{text.failed} ({error})</p>}
    {busy && <p role="status">{text.busy}</p>}
    {result && <div className="workspace">
      <section aria-label={text.results} className="panel results">
        {result.rows.length === 0 && <p>{text.empty}</p>}
        {result.rows.map((r) => <button className="result" key={r.id} aria-pressed={active === r.id} onClick={() => setActive(r.id)}>
          <strong>{r.label || r.id}</strong><small>{text.version} {r.revision} · {text[r.state] || r.state}</small>
        </button>)}
        {result.cursor && <button className="secondary" disabled={busy} onClick={(e) => search(e, true)}>{text.more}</button>}
      </section>
      {active ? <RecordDetail key={active} id={active} session={session} text={text} onUpdated={(id) => {
        setResult((value) => value && ({ ...value, cursor: null, rows: value.rows.filter((r) => r.id !== id) }));
      }} /> : <p>{text.select}</p>}
    </div>}
  </>;
}

export default function HomePage() {
  const [locale, setLocale] = useState('ja');
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const text = copy[locale];
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  async function login(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { data } = await api('/auth/login', null, { body: { email: form.get('email'), password: form.get('password') } });
      setSession(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <main className="shell console">
    <header className="topline">
      <p className="eyebrow">SARA KNOWLEDGE SERVER</p>
      <div className="row">
        <label className="language-picker">{text.language}
          <select value={locale} onChange={(event) => setLocale(event.target.value)}>
            <option value="ja">日本語</option><option value="en">English</option><option value="zh-Hans">简体中文</option>
          </select>
        </label>
        {session && <button className="secondary" onClick={() => { setSession(null); setError(null); }}>{text.signOut}</button>}
      </div>
    </header>
    <h1>{text.title}</h1>
    {error && <p role="alert">{text.failed} ({error})</p>}
    {session ? <Workspace session={session} text={text} /> : <form className="panel login" onSubmit={login}>
      <label>{text.email}<input name="email" type="email" autoComplete="username" required /></label>
      <label>{text.password}<input name="password" type="password" autoComplete="current-password" required /></label>
      <button disabled={busy}>{busy ? text.busy : text.signIn}</button>
    </form>}
  </main>;
}
