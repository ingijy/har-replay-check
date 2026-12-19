export const header = (name, value) => ({ name, value });
export const fixture = (...entries) => ({ log: { version: '1.2', entries } });
export function row(body, { path = 'a', method = 'GET', headers = [], status = 200,
  post, location, responseHeaders = [] } = {}) {
  const request = { method, headers, url: 'https://test.example/' + path };
  if (post !== undefined) request.postData = typeof post === 'string' ? { text: post } : post;
  const response = { status, headers: responseHeaders.slice(),
    content: typeof body === 'string' ? { text: body } : body };
  if (location !== undefined) response.headers.push(header('Location', location));
  return { request, response };
}

// All three fragment-free destinations exist. Only the last two redirects
// should match. A literal '#' and the encoded path byte '%23' differ.
export function redirectFragments() {
  return fixture(
    row('', { path: 'named', status: 302, location: '/done?state=ready#section' }),
    row('', { path: 'empty', status: 302, location: '/done#' }),
    row('', { path: 'local', status: 302, location: '#section' }),
    row('', { path: 'query', status: 302, location: '/done?state=ready' }),
    row('', { path: 'encoded', status: 302, location: '/done%23section' }),
    row('plain', { path: 'done' }),
    row('query', { path: 'done?state=ready' }),
    row('encoded', { path: 'done%23section' })
  );
}
