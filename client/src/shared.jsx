import React from 'react';

export const roles = { donor: 'Donor', ngo: 'NGO', volunteer: 'Volunteer' };
export const home = user => user.role === 'donor' ? '/dashboard' : '/discover';
export const date = value => new Date(value).toLocaleString('en-GB', {
  dateStyle: 'medium', timeStyle: 'short',
});
export const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function Feedback({ error }) {
  if (!error) return <p role="status" className="notice">Loading…</p>;
  const missing = [403, 404].includes(error.status);
  return <div role="alert" className="notice error">
    {missing ? 'This donation is no longer available to you.' : error.message}{' '}
    <a href={missing ? '/' : location.href}>{missing ? 'Return home' : 'Try again'}</a>
  </div>;
}

export function Field({ label, hint, name, multiline, ...props }) {
  const Input = multiline ? 'textarea' : 'input';
  return <label>{label}
    <Input name={name} required maxLength={100} {...props} />
    {hint && <small>{hint}</small>}
  </label>;
}

export function Intro({ eyebrow, title, children, action }) {
  return <header className="intro">
    <div><span className="overline">{eyebrow}</span><h1>{title}</h1>{children}</div>
    {action}
  </header>;
}

export function Brand({ user }) {
  return <a className="brand" href={user ? home(user) : '/'} aria-label="food+one home">
    <svg viewBox="0 0 50 48" width="46" aria-hidden="true">
      <path fill="currentColor" d="M2 23h46Q45 38 32 41v3H18v-3Q5 38 2 23M24 21Q5 22 6 6q18-1 18 15M26 19Q25 1 44 1q1 17-18 18"/>
      <path stroke="var(--paper)" strokeWidth="2" fill="none" d="M25 23 14 13m10 10L36 9M7 29h36"/>
    </svg>food<span>+</span>one
  </a>;
}
