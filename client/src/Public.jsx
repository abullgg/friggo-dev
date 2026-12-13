import React, { useState } from 'react';
import { api, go, loginDestination } from './api';
import { Field, home, roles } from './shared';

const steps = [
  ['List extra food', 'Share what you have, how it’s stored and when it can be picked up.'],
  ['Arrange a pickup', 'A local NGO or volunteer claims the food and calls to coordinate.'],
  ['Confirm collection', 'After the handover, the recipient marks the food as collected.'],
];

export function Landing() {
  return <>
    <section className="wrap hero">
      <div>
        <h1>Share food.<br />Feed <em>neighbours.</em></h1>
        <p>Have food to spare? Connect with local NGOs and volunteers who can pick it up and share it with people nearby.</p>
        <div className="actions">
          <a className="button" href="/register?role=donor">Donate food <span aria-hidden="true">→</span></a>
          <a className="button secondary" href="/register?role=volunteer">Find food</a>
        </div>
      </div>
      <img src="/harvest.svg" width="620" height="510" alt="A box of fresh produce and bread ready to share" />
    </section>
    <section className="guide" id="how">
      <div className="wrap"><h2>How it works</h2>
        <ol>{steps.map(([title, text], i) => <li key={title}>
          <span aria-hidden="true">0{i+1}</span>
          <div><h3>{title}</h3><p>{text}</p></div>
        </li>)}</ol>
      </div>
    </section>
    <section className="wrap narrow page" id="faq">
      <h2>Common questions</h2>
      <details><summary>Who can collect food?</summary>NGOs and individual volunteers can register to claim a whole donation. Please check that you can collect the full quantity in the pickup window.</details>
      <details><summary>Who can see my phone number?</summary>Once food is claimed, the donor and the person collecting it can see each other’s name and number. They retain access after collection. Cancelling or releasing a claim removes that access.</details>
      <details><summary>How do I know how food has been handled?</summary>Each donor declares the preparation time, storage conditions and expiry. Read the listing and discuss any concerns with the donor. Food+one does not certify food safety.</details>
    </section>
  </>;
}

export function Auth({ register, protectedPage }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const role = new URLSearchParams(location.search).get('role');
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      const { user } = await api(register ? '/auth/register' : '/auth/login', fields);
      localStorage.setItem('account', Date.now());
      const destination = loginDestination(protectedPage);
      go(register || !destination ? home(user) : destination,
        register ? 'Your account is ready.' : 'You’re logged in.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return <div className="auth">
    <div>
      <h1>{register ? 'Join food+one' : 'Welcome back'}</h1>
      <p>{register ? 'Choose how you’d like to share food in your community.' :
        protectedPage ? 'Log in to open this page.' : 'Log in to your food+one account.'}</p>
      <img src="/harvest.svg" alt="" />
    </div>
    <form className="panel" onSubmit={submit}>
      {register && <>
        <label>Account type<select name="role" required defaultValue={Object.hasOwn(roles, role) ? role : ''}>
          <option value="">Select a role</option>
          <option value="donor">Donor · Share food</option>
          <option value="ngo">NGO · Collect food</option>
          <option value="volunteer">Volunteer · Collect food</option>
        </select></label>
        <Field name="name" label="Your name or organisation" autoComplete="name" />
        <Field name="phone" label="Phone number" type="tel" autoComplete="tel" pattern="[+]?[0-9]{7,15}"
          hint="7–15 digits with an optional + prefix. Shared with your pickup partner once food is claimed." />
        <div className="pair"><Field name="city" label="City" /><Field name="area" label="Area" /></div>
      </>}
      <Field name="email" type="email" label="Email address" autoComplete="email" maxLength={254} />
      <Field name="password" type="password" label="Password" minLength={8} maxLength={128}
        autoComplete={register ? 'new-password' : 'current-password'} hint={register && 'Use 8–128 characters.'} />
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}</button>
      <p>{register ? <>Already registered? <a href="/login">Log in</a></> :
        <>New to food+one? <a href="/register">Create an account</a></>}</p>
    </form>
  </div>;
}
