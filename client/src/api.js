import { useEffect, useState } from 'react';

// Accept only page routes. Never treat a stored value as an arbitrary navigation URL.
function localPage(value) {
  const path = value?.split(/[?#]/, 1)[0];
  return /^\/(dashboard|new|manage|discover|claims|history|impact|donations\/[a-f\d]{24}(\/edit)?)\/?$/i.test(path)
    ? value : null;
}

function currentPage() {
  return localPage(location.pathname + location.search + location.hash);
}

export function loginDestination(protectedPage) {
  const stored = sessionStorage.getItem('returnTo');
  sessionStorage.removeItem('returnTo');
  return protectedPage ? currentPage() : localPage(stored);
}

export async function api(path, body, method = body ? 'POST' : 'GET', signal) {
  const response = await fetch('/api/v1' + path, {
    method, signal, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: JSON.stringify(body),
  }).catch(error => {
    if (signal?.aborted) throw error;
    throw new Error('Could not connect. Check your connection and try again.');
  });
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    const destination = currentPage();
    if (destination) sessionStorage.setItem('returnTo', destination);
    go('/login', 'Your session ended. Please log in again.');
  }
  if (!response.ok || !data) {
    const fields = data?.fields?.map(key => key.replace(/[A-Z]/g, c => ' ' + c.toLowerCase()));
    const message = fields?.length ? 'Please check ' + fields.join(', ') + '.' : data?.error;
    throw Object.assign(new Error(message || 'Service unavailable. Please try again.'), { status: response.status });
  }
  return data;
}

// Bind a success message to the write that produced it without storing private fields.
export function donationState({ _id, status, updatedAt, expired }) {
  return JSON.stringify([_id, status, updatedAt, expired]);
}

export function go(url, message, donation) {
  if (message) sessionStorage.setItem('notice', message);
  if (donation) sessionStorage.setItem('noticeState', donationState(donation));
  else sessionStorage.removeItem('noticeState');
  location.assign(url);
}

export function useData(path, allPages = false) {
  const [result, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      let data = await api(path, undefined, 'GET', signal);
      if (allPages) {
        const rows = [...data.donations];
        while (data.hasMore) {
          data = await api(path + '&page=' + (data.page + 1), undefined, 'GET', signal);
          rows.push(...data.donations);
        }
        data = Array.from(new Map(rows.map(row => [row._id, row])).values());
      }
      if (!signal.aborted) set({ data });
    }
    load().catch(error => {
      if (!signal.aborted) set({ error });
    });
    return () => controller.abort();
  }, [path, allPages]);
  return result;
}
