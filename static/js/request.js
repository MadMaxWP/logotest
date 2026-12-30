// names from logos/config.yaml in mediawiki-config
const settings = { icon: 'commons_icon', wordmark: 'commons_wordmark', tagline: 'commons_tagline', logo: 'commons' };
const labels = { icon: 'Icon', wordmark: 'Wordmark', tagline: 'Tagline', logo: 'Logo' };

const commons = title => 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':');

// same lines as the form linked on meta
export function requestText(result, link) {
  const files = Object.keys(settings).filter(part => result.files[part]).map(part => [part, result.files[part]]);
  return [
    '* Wiki this request is for: ' + result.wiki.domain + ' (' + result.wiki.id + ')',
    '* Link to new logo on Wikimedia Commons in SVG format:',
    ...files.map(([part, title]) => '** ' + labels[part] + ': ' + commons(title)),
    '* Link to view logo: ' + link,
    '* When logo should be enabled: ',
    '* When logo should be changed back (if temporary): ',
    '* Link to community discussion: ',
    '',
    'For logos/config.yaml, if permanent:',
    '```',
    result.wiki.id + ':',
    ...files.map(([part, title]) => '    ' + settings[part] + ": '" + title.replace(/'/g, "''") + "'"),
    '```'
  ].join('\n');
}

export const formLink = (result, text) => 'https://phabricator.wikimedia.org/maniphest/task/edit/form/1/?' + new URLSearchParams({
  title: 'Requesting logo change for ' + result.wiki.domain, description: text, projects: 'Wikimedia-Site-Requests'
});
