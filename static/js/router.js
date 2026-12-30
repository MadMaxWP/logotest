import { ref } from 'vue';

const read = () => ({ name: location.pathname.slice(1) || 'home', query: new URLSearchParams(location.search) });

export const route = ref(read());

export function go(url) {
  history.pushState(null, '', url);
  route.value = read();
}

export function replace(url) { history.replaceState(null, '', url); }

export const withQuery = (path, values) => {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value)).toString();
  return path + (query ? '?' + query : '');
};

addEventListener('popstate', () => { route.value = read(); });
