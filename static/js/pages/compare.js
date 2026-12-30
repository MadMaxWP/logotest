import { reactive, ref, watch } from 'vue';
import { get } from '../api.js';
import { CdxButton } from '../codex.js';
import { FileField, Loading } from '../components.js';
import { go, route, withQuery } from '../router.js';

const example = { logo1: 'File:Wikipedia-logo-v2-en.svg', logo2: 'File:Wikipedia-logo-v2-en-25-alt.svg' };

export const ComparePage = {
  components: { CdxButton, FileField, Loading },
  setup() {
    document.title = 'Compare - Logotest';
    const form = reactive({ logo1: '', logo2: '' });
    const images = ref(null), error = ref(''), busy = ref(false);
    let asked = 0;

    async function load() {
      const mine = ++asked;
      for (const name of Object.keys(form)) form[name] = route.value.query.get(name) || '';
      images.value = null;
      error.value = '';
      busy.value = !!(form.logo1 && form.logo2);
      if (!busy.value) return;
      try {
        const answer = await get('compare', form);
        if (mine === asked) images.value = answer;
      } catch (e) { if (mine === asked) error.value = e.message; }
      if (mine === asked) busy.value = false;
    }
    watch(route, now => { if (now.name === 'compare') load(); }, { immediate: true });

    function show() {
      document.activeElement.blur();
      if (form.logo1.trim() && form.logo2.trim()) go(withQuery('/compare', { logo1: form.logo1.trim(), logo2: form.logo2.trim() }));
      else { images.value = null; error.value = 'Fill in both files.'; }
    }
    function showExample() {
      Object.assign(form, example);
      show();
    }
    return { busy, error, form, images, show, showExample };
  },
  template: `
<form @submit.prevent="show">
  <p class="small">Files from Commons, or addresses of images on a Wikimedia project.</p>
  <div class="pair">
    <file-field v-model="form.logo1" label="First"/>
    <file-field v-model="form.logo2" label="Second"/>
  </div>
  <div class="bar"><cdx-button type="submit" action="progressive" weight="primary" :disabled="busy">Show</cdx-button><cdx-button type="button" weight="quiet" :disabled="busy" @click="showExample">Try an example</cdx-button></div>
</form>
<section v-if="busy || error || images" class="results">
  <loading v-if="!images" :error="error" text="Loading…"/>
  <template v-else>
    <h2>As on a project</h2>
    <div class="images"><figure v-for="(image, i) in images" :key="i"><div class="image"><img :src="image.small" :alt="image.title" width="135" @error="image.small = image.large"></div><figcaption class="small">{{ image.title }}</figcaption></figure></div>
    <h2>Large</h2>
    <div class="images"><figure v-for="(image, i) in images" :key="i"><div class="image"><img :src="image.large" :alt="image.title" width="400"></div><figcaption class="small">{{ image.title }}</figcaption></figure></div>
  </template>
</section>`
};
