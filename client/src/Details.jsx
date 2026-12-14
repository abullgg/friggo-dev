import React, { useEffect, useState } from 'react';
import { api, donationState, go } from './api';
import { date, Feedback, home, Intro, timezone } from './shared';
import DonationForm from './DonationForm';

const actions = {
  claim: ['Claim donation', 'Can you collect the entire quantity during the pickup window? You and the donor will see each other’s name and phone number.', 'Claim confirmed. Contact the donor to arrange pickup.'],
  release: ['Release claim', 'You’ll lose access to the pickup address and donor contact. This claim will leave your history.', 'Claim released.'],
  cancel: ['Cancel donation', 'This removes the listing from discovery and ends any active claim. This cannot be undone.', 'Donation cancelled.'],
  collect: ['Confirm collection', 'Have you already picked up the full donation? This completes the claim and cannot be undone.', 'Collection confirmed. Your impact has been updated.'],
  acknowledge: ['Acknowledge collection', 'Confirm that the recipient picked up this donation.', 'Collection acknowledged.'],
};

function Controls({ donor, item, url, onFailure }) {
  const [action, select] = useState('');
  const [busy, setBusy] = useState(false);
  const owner = donor && !!item.pickupAddress;
  const available = item.status === 'available' && !item.expired;
  const claimed = item.status === 'claimed';

  async function confirm() {
    setBusy(true);
    try {
      const { donation } = await api(url + '/' + action, {});
      if (action === 'release') go('/claims', actions[action][2]);
      else go(url, actions[action][2], donation);
    } catch (err) {
      if ([403, 404, 409].includes(err.status)) {
        go(url, action === 'claim' ? 'Couldn’t claim this donation. It may have expired or someone else claimed it first.'
          : 'The donation changed. Your action was not applied.');
        return;
      }
      // A lost response can mean the write committed. Read before offering another action.
      if (err.status !== 401) onFailure(err.message);
    }
  }
  function button(key, secondary = false) {
    return <button className={'button' + (secondary ? ' secondary' : '')}
      onClick={() => select(key)}>{actions[key][0]}</button>;
  }
  if (action) return <section className="panel confirm" aria-label="Confirm action">
    <h2>{actions[action][0]}?</h2><p>{actions[action][1]}</p>
    <div className="actions">
      <button autoFocus disabled={busy} onClick={() => select('')}>Go back</button>
      <button className="button" disabled={busy} onClick={confirm}>{busy ? 'Saving…' : 'Yes, ' + actions[action][0].toLowerCase()}</button>
    </div>
  </section>;
  return <div className="actions">
    {owner && available && <a className="button" href={url + '/edit'}>Edit donation</a>}
    {owner && (claimed || item.status === 'available') && button('cancel', true)}
    {owner && item.status === 'collected' && !item.acknowledgedAt && button('acknowledge')}
    {!donor && available && button('claim')}
    {!donor && claimed && button('collect')}
    {!donor && claimed && button('release', true)}
  </div>;
}

function useDonation(url, editing, revision) {
  const [result, setResult] = useState({});
  useEffect(() => {
    let pending;
    let timer;

    function stop() {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      pending?.abort();
      pending = null;
    }

    function refresh() {
      setResult(previous => ({ ...previous, checking: true }));
      if (document.hidden) {
        pending?.abort();
        pending = null;
      } else if (!pending) {
        load();
      }
    }

    async function load() {
      pending = new AbortController();
      const { signal } = pending;
      try {
        const { donation } = await api(url, undefined, 'GET', signal);
        if (signal.aborted) return;
        pending = null;
        // A form keeps its original snapshot. Public details have no private fields to refresh.
        const watchPrivate = !editing && Boolean(donation.pickupAddress);
        setResult({ revision, item: donation, checking: watchPrivate && document.hidden });
        if (!watchPrivate) {
          stop();
        } else if (!timer) {
          window.addEventListener('focus', refresh);
          document.addEventListener('visibilitychange', refresh);
          timer = setInterval(() => {
            if (!document.hidden) refresh();
          }, 15000);
        }
      } catch (error) {
        if (signal.aborted) return;
        stop();
        setResult({ revision, error });
      }
    }
    load();
    return stop;
  }, [url, editing, revision]);
  return result.revision === revision ? result : {};
}

export default function Details({ user, id, editing, notice, noticeState }) {
  const url = '/donations/' + id;
  const [failure, setFailure] = useState(null);
  const { item, error, checking } = useDonation(url, editing, failure);
  const donor = user.role === 'donor';

  if (!item) return <Feedback error={error} />;
  if (editing) return donor && item.pickupAddress && item.status === 'available' && !item.expired
    ? <DonationForm donation={item} user={user} />
    : <p role="alert">Editing isn’t available. <a href={url}>View donation</a></p>;

  return <>
    {!checking && !failure && noticeState === donationState(item) &&
      <div role="status" className="notice">{notice}</div>}
    <Intro eyebrow={item.status + (item.expired ? ' · Expired' : '')} title={item.title}>
      <p>{item.quantity} {item.unit} · {item.category} · {item.area}, {item.city}</p>
    </Intro>
    <div className="pair info">
      <section className="panel"><h2>Food details</h2>
        <p className="description">{item.description}</p>
        <dl>
          <dt>Prepared</dt><dd>{date(item.preparedAt)}</dd>
          <dt>Storage</dt><dd>{item.storageCondition}</dd>
          <dt>Expiry</dt><dd>{date(item.expiresAt)}</dd>
        </dl>
        <small>Declared by the donor on {date(item.declarationAcceptedAt)}. Food+one does not certify food safety.</small>
      </section>
      <section className="panel"><h2>Pickup</h2>
        <dl>
          <dt>Window · {timezone}</dt><dd>{date(item.pickupStart)} – {date(item.pickupEnd)}</dd>
          {checking && <><dt>Private details</dt><dd>Checking access…</dd></>}
          {!checking && item.pickupAddress && <><dt>Address</dt><dd>{item.pickupAddress}</dd></>}
          {!checking && item.contact && <><dt>{donor ? 'Recipient' : 'Donor'}</dt>
            <dd>{item.contact.name} · <a href={'tel:' + item.contact.phone}>{item.contact.phone}</a></dd></>}
          {item.claimedAt && <>
            <dt>{item.status === 'cancelled' ? 'Claim placed before cancellation' :
              item.status === 'collected' ? 'Claim placed before collection' : 'Claim placed'}</dt>
            <dd>{date(item.claimedAt)}</dd>
          </>}
          {item.collectedAt && <><dt>Collected at</dt><dd>{date(item.collectedAt)}</dd></>}
          {item.acknowledgedAt && <><dt>Acknowledged by donor at</dt><dd>{date(item.acknowledgedAt)}</dd></>}
        </dl>
        {item.status === 'available' && !item.expired && <small>Contact details are shared after a claim. The pickup address is private to the donor and claimant.</small>}
      </section>
    </div>
    {item.expired && <p className="notice error">This food has expired.
      {!donor && item.status === 'claimed' && ' Only confirm a collection that has already taken place.'}</p>}
    {donor && item.status === 'claimed' && <p className="notice">Editing is locked while this food is claimed.</p>}
    {failure && <p role="alert" className="error notice">{failure.message} Check the updated details before trying again.</p>}
    <Controls key={item.updatedAt + item.expired} item={item} donor={donor} url={url}
      onFailure={message => setFailure({ message })} />
    <div className="actions"><a href={home(user)}>Back to {donor ? 'dashboard' : 'discovery'}</a>
      <a href="/history">View history</a></div>
  </>;
}
