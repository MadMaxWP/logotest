import { computed, ref } from 'vue';
import { findFiles, get } from './api.js';
import { CdxButton, CdxField, CdxLookup, CdxMessage, CdxProgressIndicator } from './codex.js';
import { isMine, nameOf, own, read } from './own.js';

export const Loading = {
  props: { error: String, text: String },
  components: { CdxMessage, CdxProgressIndicator },
  template: `<cdx-message v-if="error" type="error">{{ error }}</cdx-message><div v-else class="loading"><cdx-progress-indicator>{{ text }}</cdx-progress-indicator></div>`
};

const Suggest = {
  props: { modelValue: String, label: String, help: String, placeholder: String, find: Function },
  emits: ['update:modelValue'],
  components: { CdxField, CdxLookup },
  setup(props) {
    const items = ref([]), selected = ref(null);
    let timer, asked = 0;
    function look(text) {
      clearTimeout(timer);
      const mine = ++asked;
      if (text.trim().length < 2) { items.value = []; return; }
      timer = setTimeout(async () => {
        const found = await props.find(text.trim());
        if (mine === asked) items.value = found;
      }, 200);
    }
    return { items, look, selected };
  },
  template: `
<cdx-field>
  <template #label>{{ label }}</template>
  <template v-if="help" #help-text>{{ help }}</template>
  <div class="with-button"><cdx-lookup v-model:selected="selected" :input-value="modelValue" :menu-items="items" :placeholder="placeholder" autocapitalize="off" spellcheck="false" @update:input-value="$emit('update:modelValue', String($event))" @input="look"/><slot/></div>
</cdx-field>`
};

let wikis;
async function findWikis(text) {
  try { wikis = wikis || await get('wikis'); } catch (e) { return []; }
  // hiwiki, hi.wikipedia.org or a whole address
  const wanted = text.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace('.m.', '.');
  // the ones that start with it first
  const first = wikis.filter(wiki => wiki.domain.startsWith(wanted) || wiki.id.startsWith(wanted));
  const exact = first.filter(wiki => wiki.id === wanted || wiki.domain === wanted);
  const others = wikis.filter(wiki => wiki.domain.includes(wanted) || wiki.id.includes(wanted));
  return [...new Set([...exact, ...first, ...others])].slice(0, 8).map(wiki => ({ value: wiki.domain, description: wiki.id }));
}

export const WikiField = {
  props: { modelValue: String },
  emits: ['update:modelValue'],
  components: { Suggest },
  setup: () => ({ findWikis }),
  template: `<suggest :model-value="modelValue" label="Project" placeholder="hi.wikipedia.org or hiwiki" :find="findWikis" @update:model-value="$emit('update:modelValue', $event)"/>`
};

export const FileField = {
  props: { modelValue: String, label: String, help: String, part: String },
  emits: ['update:modelValue'],
  components: { CdxButton, Suggest },
  setup(props, { emit }) {
    const input = ref(null), problem = ref('');
    const text = computed(() => (isMine(props.modelValue) ? nameOf(props.modelValue) : props.modelValue));
    const note = computed(() => (isMine(props.modelValue) ? 'Stays in your browser, not uploaded anywhere.' : ''));
    async function choose(event) {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      problem.value = '';
      try {
        const { value, url } = await read(file);
        own[props.part] = { value, url };
        emit('update:modelValue', value);
      } catch (e) { problem.value = e.message; }
    }
    return { choose, find: async text => (await findFiles(text)).map(value => ({ value })), input, note, problem, text };
  },
  template: `
<suggest :model-value="text" :label="label" :help="problem || note || help" placeholder="File:Example.svg" :find="find" @update:model-value="$emit('update:modelValue', $event)">
  <template v-if="part"><cdx-button type="button" :aria-label="label + ' from your computer'" @click="input.click()">Browse</cdx-button><input ref="input" type="file" accept=".svg" hidden @change="choose"></template>
</suggest>`
};

// put the files from the computer in here, the server never gets them
async function withOwn(address) {
  let text;
  try { text = await (await fetch(address)).text(); } catch (e) { return 'The tool did not answer. Please try again in a moment.'; }
  for (const [part, file] of Object.entries(own)) text = text.replaceAll('https://mine.invalid/' + part, file.url);
  return text;
}

const hasOwn = address => address.includes('=mine%3A');

// a link can't hold those files, so the page is written into the new tab
export async function openOwn(event, address) {
  if (!hasOwn(address)) return;
  event.preventDefault();
  const tab = window.open('');
  if (!tab) return;
  const frame = tab.document.createElement('iframe');
  frame.setAttribute('sandbox', '');
  frame.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; border: 0; background: #fff;';
  tab.document.title = 'Preview';
  tab.document.body.append(frame);
  frame.srcdoc = await withOwn(address);
}

export const Preview = {
  props: { address: String, title: String },
  setup(props) {
    const page = ref(null);
    const mine = hasOwn(props.address);
    if (mine) withOwn(props.address).then(text => { page.value = text; });
    return { mine, page };
  },
  template: `<iframe v-if="mine" :srcdoc="page || ''" :title="title" sandbox scrolling="no" tabindex="-1"></iframe><iframe v-else :src="address" :title="title" sandbox scrolling="no" tabindex="-1"></iframe>`
};
