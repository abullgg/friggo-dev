import React from 'react';
import { useData } from './api';
import { date, Feedback, Field, home, Intro, roles, timezone } from './shared';

const params = new URLSearchParams(location.search);
const size = 10;
const page = /^[1-9]\d{0,5}$/.test(params.get('page')) ? Number(params.get('page')) : 1;

function Pager({ more }) {
  function link(number) {
    const query = new URLSearchParams(params);
    query.set('page', number);
    return '?' + query;
  }
  return (page > 1 || more) && <nav className="pager" aria-label="Pages">
    {page > 1 && <a href={link(page-1)}>← Previous</a>}
    Page {page}
    {more && <a href={link(page+1)}>Next →</a>}
  </nav>;
}

function Rows({ items, children }) {
  if (!items.length) return <div className="notice">{children}</div>;
  return <>
    <small>Times in {timezone}</small>
    <ul className="rows">{items.map(item => <li key={item._id}>
      <a href={'/donations/' + item._id}>
        <div>
          <span className="overline">{item.status}{item.expired && ' · Expired'}</span>
          <h3>{item.title}</h3>
          <p>{item.quantity} {item.unit} · {item.category}</p>
          <p>{item.area}, {item.city}</p>
        </div>
        <div>
          <p><strong>Pickup</strong> {date(item.pickupStart)} – {date(item.pickupEnd)}</p>
          <p><strong>Expires</strong> {date(item.expiresAt)}</p>
          <small>Prepared {date(item.preparedAt)} · {item.storageCondition}</small>
        </div>
        <span>View →</span>
      </a>
    </li>)}</ul>
  </>;
}

export function Discover() {
  const query = new URLSearchParams({ page, limit: size });
  const filters = ['city', 'area', 'category'];
  for (const key of filters) {
    const value = params.get(key)?.trim();
    if (value) query.set(key, value);
  }
  const { data, error } = useData('/donations?' + query);
  return <>
    <Intro eyebrow="Available donations" title="Find food">
      <p>Search by exact city, area or category. Leave fields blank to see all available food.</p>
    </Intro>
    <form className="filters" role="search">
      {filters.map(key => <Field key={key} label={key[0].toUpperCase()+key.slice(1)}
        name={key} required={false} defaultValue={query.get(key) || ''} />)}
      <button className="button">Search</button><a href="/discover">Clear</a>
    </form>
    {!data ? <Feedback error={error} /> : <>
      <Rows items={data.donations}>No donations found. Try a wider search or check back later.</Rows>
      <Pager more={data.hasMore} />
    </>}
  </>;
}

export function Personal({ user, path }) {
  const dashboard = path === '/dashboard';
  const history = path === '/history';
  const donor = user.role === 'donor';
  // The API has no status filter. Include older active pickups before paginating locally.
  const { data, error } = useData(history ? '/me/donations?limit=' + size + '&page=' + page :
    '/me/donations?limit=100', !history);
  const active = !history && data?.filter(row => row.status === 'claimed' ||
    (row.status === 'available' && !row.expired));
  const title = history ? (donor ? 'Donation history' : 'Claim history') :
    dashboard ? 'Hello, ' + user.name : donor ? 'Manage donations' : 'Active claims';
  const start = dashboard ? 0 : (page-1)*size;
  const action = donor ? <a className="button" href="/new">Create donation</a> :
    <a className="button" href="/discover">Find food</a>;
  return <>
    <Intro eyebrow={roles[user.role] + ' · ' + user.area + ', ' + user.city} title={title} action={action}>
      {history && <p>{donor ? 'All your listings, including expired and cancelled donations.' :
        'Current, collected and cancelled claims. Releasing a claim removes it from this list.'}</p>}
      {path === '/manage' && <p>Open a listing to edit or cancel it. Find past donations and acknowledge collections in <a href="/history">history</a>.</p>}
    </Intro>
    {!data ? <Feedback error={error} /> : <>
      {dashboard && <>
        <div className="stats">
          <div><strong>{active.filter(row => row.status === 'available').length}</strong> Available</div>
          <div><strong>{active.filter(row => row.status === 'claimed').length}</strong> Claimed</div>
          <div><strong>{data.filter(row => row.status === 'collected').length}</strong> Collected</div>
        </div>
        <div className="intro"><h2>Active donations</h2><a href="/manage">Manage all →</a></div>
      </>}
      <Rows items={history ? data.donations : active.slice(start, start + (dashboard ? 4 : size))}>
        {history ? 'No records on this page.' : donor ?
          'No active donations here. Create a donation when you have extra food to share.' :
          'No active claims here. Find food to arrange a pickup.'}
      </Rows>
      {!dashboard && <Pager more={history ? data.hasMore : active.length > start + size} />}
      {dashboard && <div className="actions"><a href="/history">Donation history</a><a href="/impact">Your impact</a></div>}
    </>}
  </>;
}

export function Impact({ user }) {
  const { data, error } = useData('/me/impact');
  return <>
    <Intro eyebrow={roles[user.role]} title="Your impact">
      <p>Every confirmed collection counts. Quantities are grouped by unit.</p>
    </Intro>
    {!data ? <Feedback error={error} /> : <>
      <div className="stats"><div><strong>{data.completedCollections}</strong> Completed collections</div></div>
      {!data.completedCollections ? <p>Your food totals will appear after your first collection. <a href={home(user)}>Get started</a></p> :
        <table><caption>Food {user.role === 'donor' ? 'shared' : 'collected'}</caption>
          <thead><tr><th>Quantity</th><th>Unit</th><th>Collections</th></tr></thead>
          <tbody>{data.quantities.map(row => <tr key={row.unit}><td>{Number(row.quantity.toPrecision(15))}</td>
            <th scope="row">{row.unit}</th><td>{row.count}</td></tr>)}</tbody>
        </table>}
      <div className="actions"><a href="/history">View history →</a></div>
    </>}
  </>;
}
