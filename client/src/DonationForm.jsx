import React, { useState } from 'react';
import { api, go } from './api';
import { Field, Intro, timezone } from './shared';

function local(value) {
  const time = new Date(value);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function DonationForm({ user, donation }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const back = donation ? '/donations/' + donation._id : '/manage';
  const initial = donation || { city: user.city, area: user.area };
  function field(name, label, props) {
    const time = props?.type === 'datetime-local';
    const value = initial[name];
    return <Field {...{ name, label }} defaultValue={time && value ? local(value) : value} {...props} />;
  }

  async function save(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      fields.quantity = Number(fields.quantity);
      if (!(fields.quantity > 0)) throw new Error('Enter a quantity greater than zero.');
      for (const key of ['preparedAt', 'expiresAt', 'pickupStart', 'pickupEnd']) {
        fields[key] = donation && fields[key] === local(donation[key])
          ? donation[key] : new Date(fields[key]).toISOString();
      }
      const { preparedAt, pickupStart, pickupEnd, expiresAt } = fields;
      if (preparedAt > pickupStart || pickupStart >= pickupEnd || pickupEnd > expiresAt) {
        throw new Error('Start pickup at or after preparation. End it after the start and no later than expiry.');
      }
      fields.declarationAccepted = true;
      for (const key of Object.keys(fields)) {
        if (typeof fields[key] === 'string') fields[key] = fields[key].trim();
        if (!fields[key]) throw new Error('Fill out every field before saving.');
        if (fields[key] === donation?.[key]) delete fields[key];
      }
      if (Object.keys(fields).length === 1) throw new Error('Change at least one field before saving.');
      if (donation) fields.version = donation.version;
      const result = await api(donation ? back : '/donations', fields, donation ? 'PATCH' : 'POST');
      go('/donations/' + result.donation._id, donation ? 'Changes saved.' : 'Donation published.', result.donation);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  const time = { type: 'datetime-local' };
  return <div className="wrap narrow">
    <Intro title={donation ? 'Edit donation' : 'Share food'} eyebrow="Donor">
      <p>All fields are required. Keep names, phone numbers and street addresses out of public fields.</p>
    </Intro>
    <form onSubmit={save}>
      <fieldset className="panel">
        <legend>Food details</legend>
        {field('title', 'Food title', { maxLength: 150 })}
        {field('description', 'Description', { multiline: true, maxLength: 2000, hint: 'Include ingredients, allergens and packaging where known.' })}
        {field('category', 'Category', { maxLength: 60, placeholder: 'e.g. Grains' })}
        <div className="pair">
          {field('quantity', 'Quantity', { type: 'number', min: 0, step: 'any' })}
          {field('unit', 'Unit', { maxLength: 30, placeholder: 'e.g. kg or packs' })}
        </div>
        {field('storageCondition', 'Storage conditions', { maxLength: 300 })}
      </fieldset>
      <fieldset className="panel">
        <legend>Preparation and pickup</legend>
        <p>Times are local to {timezone}. Expiry must be in the future.</p>
        <div className="pair">{field('preparedAt', 'Prepared at', time)}{field('expiresAt', 'Expires at', time)}</div>
        <div className="pair">{field('pickupStart', 'Pickup starts', time)}{field('pickupEnd', 'Pickup ends', time)}</div>
        <div className="pair">{field('city', 'City')}{field('area', 'Area')}</div>
        {field('pickupAddress', 'Pickup address', { multiline: true, maxLength: 500,
          hint: 'Only you and the confirmed claimant can see this address.' })}
      </fieldset>
      <label className="check"><input name="declarationAccepted" type="checkbox" required />
        I confirm the preparation, storage and expiry information is accurate and I have handled the food responsibly.
      </label>
      {error && <div className="notice error" role="alert">{error.status === 409 ?
        <>The donation changed or expired. Your changes weren’t saved. <a href={back}>Check current details</a></> : error.message}</div>}
      <div className="actions">
        <button className="button" disabled={busy}>{busy ? 'Saving…' : donation ? 'Save changes' : 'Publish donation'}</button>
        <a href={back}>Discard</a>
      </div>
    </form>
  </div>;
}
