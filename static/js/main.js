import { computed, createApp } from 'vue';
import { CdxTab, CdxTabs } from './codex.js';
import { AboutPage } from './pages/about.js';
import { ComparePage } from './pages/compare.js';
import { TestPage } from './pages/test.js';
import { go, route } from './router.js';

const tabs = [
  { name: 'home', label: 'Test', url: '/' },
  { name: 'compare', label: 'Compare', url: '/compare' },
  { name: 'about', label: 'About', url: '/about' }
];

const source = 'https://github.com/MadMaxWP/logotest';
const { commit, logo } = document.getElementById('app').dataset;

const App = {
  components: { AboutPage, CdxTab, CdxTabs, ComparePage, TestPage },
  setup() {
    const active = computed({
      get: () => route.value.name,
      set: name => { if (name !== route.value.name) go(tabs.find(tab => tab.name === name).url); }
    });
    return { active, commit, logo, route, source, tabs };
  },
  template: `
<header>
  <h1><img :src="logo" alt="" width="36" height="36">Logotest</h1>
  <p>See a new logo on a Wikimedia project before it is changed.</p>
</header>
<main>
  <cdx-tabs v-model:active="active" framed>
    <cdx-tab v-for="tab in tabs" :key="tab.name" :name="tab.name" :label="tab.label">
      <template v-if="route.name === tab.name">
        <test-page v-if="tab.name === 'home'"/>
        <compare-page v-else-if="tab.name === 'compare'"/>
        <about-page v-else/>
      </template>
    </cdx-tab>
  </cdx-tabs>
</main>
<footer>
  <p>Brought to you by <a href="https://meta.wikimedia.org/wiki/User:Max">Max</a></p>
  <p><a :href="source">Source</a><template v-if="commit"> (<a class="mono" :href="source + '/commit/' + commit">{{ commit.slice(0, 7) }}</a>)</template> &middot; <a :href="source + '/issues'">Report an issue</a></p>
</footer>`
};

createApp(App).mount('#app');
