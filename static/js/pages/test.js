import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { get } from '../api.js';
import { CdxButton, CdxMessage, CdxSelect, CdxToggleButtonGroup, CdxToggleSwitch } from '../codex.js';
import { FileField, Loading, openOwn, Preview, WikiField } from '../components.js';
import { isMine, nameOf, own } from '../own.js';
import { formLink, requestText } from '../request.js';
import { go, replace, route, withQuery } from '../router.js';

const fields = [
  { name: 'icon', label: 'Icon', help: 'The symbol alone. For Vector 2022 and Timeless.' },
  { name: 'wordmark', label: 'Wordmark', help: 'The name of the project. For Vector 2022, Timeless and mobile.' },
  { name: 'tagline', label: 'Tagline', help: 'The line under the name. For Vector 2022.' },
  { name: 'logo', label: 'Logo', help: 'Symbol and name in one image. For Vector legacy and MonoBook.' }
];
const example = {
  wiki: 'test.wikipedia.org',
  icon: 'File:Wikipedia-logo-v2-25-alt.svg',
  wordmark: 'File:WP25 Vector 2022 LOGO.svg',
  tagline: 'File:WP25 Vector 2022 LINE.svg',
  logo: 'File:Wikipedia-logo-v2-en-25-alt.svg'
};
// narrower than this and the logo moves or goes away, so the page is shrunk instead
const narrowest = { 'vector-2022': 660, vector: 700, monobook: 860, timeless: 1110 };
const views = [{ value: 'new', label: 'New' }, { value: 'current', label: 'Current' }];

export const TestPage = {
  components: { CdxButton, CdxMessage, CdxSelect, CdxToggleButtonGroup, CdxToggleSwitch, FileField, Loading, Preview, WikiField },
  setup() {
    document.title = 'Logotest';
    const form = reactive({ wiki: '', icon: '', wordmark: '', tagline: '', logo: '' });
    const result = ref(null), shown = ref({}), error = ref(''), busy = ref(false), results = ref(null);
    const skin = ref('all'), view = ref('new'), dark = ref(false), currentSeen = ref(false), copied = ref('');
    const formBox = ref(null), width = ref(0);
    const watcher = new ResizeObserver(([entry]) => { width.value = entry.contentRect.width; });
    onMounted(() => watcher.observe(formBox.value));
    onUnmounted(() => watcher.disconnect());
    let asked = 0;

    async function load() {
      const mine = ++asked;
      const { query } = route.value;
      for (const name of Object.keys(form)) form[name] = query.get(name) || '';
      result.value = null;
      error.value = copied.value = '';
      view.value = 'new';
      currentSeen.value = false;
      busy.value = !!form.wiki;
      if (!form.wiki) return;
      const values = Object.fromEntries(Object.entries(form).filter(([, value]) => value));
      const gone = Object.entries(values).find(([name, value]) => isMine(value) && (own[name] || {}).value !== value);
      try {
        if (gone) throw new Error(nameOf(gone[1]) + ' has to be chosen again.');
        const answer = await get('test', values);
        if (mine !== asked) return;
        shown.value = values;
        result.value = answer;
        const wanted = query.get('skin') || query.get('useskin');
        skin.value = answer.skins.some(item => item.key === wanted) ? wanted : 'all';
      } catch (e) { if (mine === asked) error.value = e.message; }
      if (mine === asked) busy.value = false;
    }
    watch(route, now => { if (now.name === 'home') load(); }, { immediate: true });
    watch(view, now => { if (now === 'current') currentSeen.value = true; });

    async function show() {
      document.activeElement.blur();
      if (!form.wiki.trim()) { result.value = null; error.value = 'Choose a project first.'; return; }
      go(withQuery('/', Object.fromEntries(Object.entries(form).map(([name, value]) => [name, value.trim()]))));
      await nextTick();
      if (results.value) results.value.scrollIntoView({ block: 'start' });
    }

    function showExample() {
      Object.assign(form, example);
      show();
    }
    function fit(item) {
      const box = width.value - 2, page = narrowest[item.key] || 0;
      if (box >= page) return { frame: {}, page: {} };
      const scale = box / page, height = Math.max(160, 280 * scale);
      return { frame: { height: height + 2 + 'px' }, page: { width: page + 'px', height: height / scale + 'px', transform: 'scale(' + scale + ')' } };
    }
    const changed = computed(() => !!result.value && Object.keys(result.value.files).length > 0);
    const fromHere = computed(() => Object.values(shown.value).some(isMine));
    const skinItems = computed(() => [{ value: 'all', label: 'All skins' }, ...result.value.skins.map(item => ({ value: item.key, label: item.title }))]);
    const visible = computed(() => result.value.skins.filter(item => skin.value === 'all' || item.key === skin.value));
    const chooseSkin = value => { skin.value = value; replace(withQuery('/', { ...shown.value, skin: value === 'all' ? '' : value })); };
    const address = (item, values = shown.value) => withQuery('/preview', { skin: item.key, ...values, dark: dark.value && item.dark ? '1' : '' });
    const full = item => (view.value === 'current' ? current(item) : address(item)) + '&full=1';
    const current = item => address(item, { wiki: shown.value.wiki });
    const request = computed(() => requestText(result.value, withQuery(location.origin + '/', shown.value)));
    async function copy() {
      try { await navigator.clipboard.writeText(request.value); copied.value = 'Copied.'; } catch (e) { copied.value = 'The browser did not allow copying.'; }
    }
    return { address, busy, changed, chooseSkin, copied, copy, current, currentSeen, dark, error, fields, fit, form, formBox, formLink, fromHere, full, openOwn, request, result, results, show, showExample, skin, skinItems, view, views, visible };
  },
  template: `
<form ref="formBox" @submit.prevent="show">
  <div class="half"><wiki-field v-model="form.wiki"/></div>
  <p class="small">SVG files from Commons or from your computer. One is enough. Files from your computer stay in your browser.</p>
  <div class="pair"><file-field v-for="field in fields" :key="field.name" v-model="form[field.name]" :part="field.name" :label="field.label" :help="field.help"/></div>
  <div class="bar"><cdx-button type="submit" action="progressive" weight="primary" :disabled="busy">Show</cdx-button><cdx-button type="button" weight="quiet" :disabled="busy" @click="showExample">Try an example</cdx-button></div>
</form>
<section v-if="busy || error || result" ref="results" class="results">
  <loading v-if="!result" :error="error" text="Loading…"/>
  <template v-else>
    <cdx-message v-for="problem in result.problems" :key="problem" type="warning">{{ problem }}</cdx-message>
    <div class="bar">
      <span>{{ result.wiki.domain }}</span>
      <cdx-select v-if="result.skins.length > 1" :selected="skin" :menu-items="skinItems" aria-label="Skin" @update:selected="chooseSkin"/>
      <cdx-toggle-button-group v-if="changed" v-model="view" :buttons="views"/>
      <cdx-toggle-switch v-if="visible.some(item => item.dark)" v-model="dark">Dark mode</cdx-toggle-switch>
    </div>
    <template v-for="item in visible" :key="item.key">
      <h2>{{ item.title }} <a class="small" :href="full(item)" target="_blank" @click="openOwn($event, full(item))">Open full page</a></h2>
      <div class="frame" :class="{ mobile: item.mobile }" :style="fit(item).frame">
        <preview v-show="view === 'new'" :key="address(item)" :style="fit(item).page" :address="address(item)" :title="item.title"/>
        <preview v-if="currentSeen" v-show="view === 'current'" :key="'current' + current(item)" :style="fit(item).page" :address="current(item)" :title="item.title + ', current'"/>
      </div>
    </template>
    <template v-if="changed">
      <h2>Request</h2>
      <p v-if="fromHere">Upload the files to Commons first to get the text for the task.</p>
      <template v-else>
        <p>Fill in the empty lines in the Phabricator form. Temporary logos can stay for 31 days at most.</p>
        <pre class="message">{{ request }}</pre>
        <div class="bar left"><a class="cdx-button cdx-button--fake-button cdx-button--fake-button--enabled" :href="formLink(result, request)" target="_blank">Open Phabricator form</a><cdx-button @click="copy">Copy</cdx-button><span role="status">{{ copied }}</span></div>
      </template>
    </template>
  </template>
</section>`
};
