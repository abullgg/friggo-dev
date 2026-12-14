import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, go, useData } from './api';
import { Brand, Feedback, home, roles } from './shared';
import { Landing, Auth } from './Public';
import DonationForm from './DonationForm';
import Details from './Details';
import { Personal, Discover, Impact } from './Lists';
import './style.css';

const path = location.pathname.replace(/\/+$/, '') || '/';
const match = path.match(/^\/donations\/([a-f0-9]{24})(\/edit)?$/i);
const publicPage = ['/', '/register', '/login'].includes(path);
const titles = {
  '/': 'Share food with neighbours', '/register': 'Create account', '/login': 'Log in',
  '/dashboard': 'Donor dashboard', '/new': 'Create donation', '/manage': 'My donations',
  '/discover': 'Find food', '/claims': 'Active claims', '/history': 'History', '/impact': 'Your impact',
};
const notice = sessionStorage.getItem('notice');
const noticeState = sessionStorage.getItem('noticeState');
sessionStorage.removeItem('notice');
sessionStorage.removeItem('noticeState');

// Recheck the cookie when a browser restores a page from its back/forward cache.
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
window.addEventListener('storage', event => {
  if (event.key === 'account') location.reload();
});

function Navigation({ user }) {
  const [open, toggle] = useState(false);
  const [error, setError] = useState('');
  const links = !user ? { '/#how': 'How it works', '/#faq': 'FAQs', '/login': 'Log in' }
    : user.role === 'donor' ? { '/dashboard': 'Dashboard', '/manage': 'My donations' }
      : { '/discover': 'Find food', '/claims': 'Active claims' };
  if (user) Object.assign(links, { '/history': 'History', '/impact': 'Impact' });

  async function logout() {
    try {
      await api('/auth/logout', {});
      sessionStorage.removeItem('returnTo');
      localStorage.setItem('account', Date.now());
      go('/', 'You’ve logged out.');
    } catch (err) { setError(err.message); }
  }

  return <header className="top"><div className="wrap bar">
    <Brand user={user} />
    <button className="toggle secondary button" aria-expanded={open} aria-controls="links"
      onClick={() => toggle(!open)}>{open ? 'Close' : 'Menu'}</button>
    <nav id="links" className={open ? 'open' : ''} aria-label="Main">
      {Object.entries(links).map(([href, label]) =>
        <a key={href} href={href} aria-current={href === path ? 'page' : undefined}
          onClick={() => toggle(false)}>{label}</a>)}
      {user ? <>
        <div className="identity"><strong title={user.name}>{user.name}</strong><small>{roles[user.role]}</small></div>
        <button onClick={logout}>Log out</button>
      </> : <a className="button" href="/register">Join food+one</a>}
    </nav>
    {error && <p role="alert">{error}</p>}
  </div></header>;
}

function Screen({ user }) {
  if (!user) {
    if (path === '/') return <Landing />;
    return <Auth register={path === '/register'} protectedPage={!publicPage} />;
  }
  const donor = user.role === 'donor';
  if (match) return <Details user={user} id={match[1]} editing={!!match[2]}
    notice={notice} noticeState={noticeState} />;
  if (path === '/impact') return <Impact user={user} />;
  if (donor && path === '/new') return <DonationForm user={user} />;
  if (!donor && path === '/discover') return <Discover />;
  if (path === '/history' || (donor ? ['/manage', '/dashboard'].includes(path) : path === '/claims')) {
    return <Personal user={user} path={path} />;
  }
  return <><h1>Page unavailable</h1><a href={home(user)}>Back to your account</a></>;
}

function App() {
  const { data, error } = useData('/auth/me');
  const user = data?.user;
  const pending = !data && !error;
  const failed = error && error.status !== 401;
  React.useEffect(() => {
    if (user && publicPage) location.replace(home(user));
  }, [user]);
  if (user && publicPage) return null;
  const landing = !user && path === '/';
  const title = !user && !publicPage ? 'Log in' : match ? (match[2] ? 'Edit donation' : 'Donation details')
    : titles[path] || 'Page unavailable';
  return <>
    <title>{title + ' · food+one'}</title>
    <a className="skip" href="#main">Skip to content</a>
    {pending && !publicPage ? <header className="top"><div className="wrap bar"><Brand /></div></header> :
      <Navigation user={user} />}
    <main id="main" tabIndex={-1} className={landing ? '' : 'wrap page'}>
      {notice && !noticeState && <div className={landing ? 'wrap' : ''}><div role="status" className="notice">{notice}</div></div>}
      {failed && <div className="wrap"><Feedback error={error} /></div>}
      {!publicPage && pending ? <Feedback /> : (publicPage || !failed) && <Screen user={user} />}
    </main>
    <footer><div className="wrap"><Brand user={user} /><small>Sharing surplus food with neighbours.</small></div></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
