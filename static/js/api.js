export async function get(path, values = {}) {
  let response, data;
  try {
    response = await fetch('/api/' + path + '?' + new URLSearchParams(values));
    data = await response.json();
  } catch (e) {
    throw new Error('The tool did not answer. Please try again in a moment.');
  }
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

export async function findFiles(text) {
  const query = new URLSearchParams({ action: 'opensearch', format: 'json', formatversion: 2, namespace: 6, limit: 20, search: text, origin: '*' });
  try {
    const answer = await (await fetch('https://commons.wikimedia.org/w/api.php?' + query)).json();
    return answer[1].filter(name => /\.svg$/i.test(name)).slice(0, 8);
  } catch (e) { return []; }
}
