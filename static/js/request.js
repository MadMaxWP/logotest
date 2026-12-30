// names from logos/config.yaml in mediawiki-config
const settings = { logo: 'commons', icon: 'commons_icon', wordmark: 'commons_wordmark', tagline: 'commons_tagline' };
const labels = { logo: 'Logo', icon: 'Icon', wordmark: 'Wordmark', tagline: 'Tagline' };

export function requestText(result, link) {
  const files = Object.keys(settings).filter(part => result.files[part]).map(part => [part, result.files[part]]);
  return [
    'Please change the logo of ' + result.wiki.domain + ' (' + result.wiki.id + ').',
    '',
    ...files.map(([part, title]) => '* ' + labels[part] + ': https://commons.wikimedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':')),
    '* Preview: ' + link,
    '* Discussion: ',
    '',
    'For logos/config.yaml:',
    '```',
    result.wiki.id + ':',
    ...files.map(([part, title]) => '    ' + settings[part] + ": '" + title.replace(/'/g, "''") + "'"),
    '```'
  ].join('\n');
}
