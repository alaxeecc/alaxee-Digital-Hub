import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const searchWidget = await readFile(
  new URL('../src/modules/core/search/SearchWidget.vue', import.meta.url),
  'utf8',
)

test('Home search receives focus after its async widget mounts', () => {
  assert.match(searchWidget, /import \{ onMounted, ref \} from 'vue'/)
  assert.match(searchWidget, /const searchInput = ref<HTMLInputElement \| null>\(null\)/)
  assert.match(searchWidget, /onMounted\(\(\) => \{\s*searchInput\.value\?\.focus\(\{ preventScroll: true \}\)\s*\}\)/)
  assert.match(searchWidget, /<input[\s\S]*?ref="searchInput"[\s\S]*?autofocus/)
})
