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
  const wanted = text.toLowerCase();
  // the ones that start with it first
  const first = wikis.filter(wiki => wiki.domain.startsWith(wanted) || wiki.id.startsWith(wanted));
  const exact = first.filter(wiki => wiki.id === wanted || wiki.domain === wanted);
  const others = wikis.filter(wiki => wiki.domain.includes(wanted) || wiki.name.toLowerCase().includes(wanted));
  return [...new Set([...exact, ...first, ...others])].slice(0, 8).map(wiki => ({ value: wiki.domain, description: wiki.name }));
}

export const WikiField = {
  props: { modelValue: String },
  emits: ['update:modelValue'],
  components: { Suggest },
  setup: () => ({ findWikis }),
  template: `<suggest :model-value="modelValue" label="Project" placeholder="hi.wikipedia.org" :find="findWikis" @update:model-value="$emit('update:modelValue', $event)"/>`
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

export const Preview = {
  props: { address: String, title: String },
  emits: ['load'],
  setup(props) {
    const page = ref(null);
    const mine = props.address.includes('=mine%3A');
    if (mine) {
      fetch(props.address).then(answer => answer.text()).then(text => {
        // put the files in here, the server never gets them
        for (const [part, file] of Object.entries(own)) text = text.replaceAll('https://mine.invalid/' + part, file.url);
        page.value = text;
      }, () => { page.value = 'The tool did not answer. Please try again in a moment.'; });
    }
    return { mine, page };
  },
  template: `<iframe v-if="mine" :srcdoc="page || ''" :title="title" sandbox @load="$emit('load', $event)"></iframe><iframe v-else :src="address" :title="title" sandbox loading="lazy" @load="$emit('load', $event)"></iframe>`
};
