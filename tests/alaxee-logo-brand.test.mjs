import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const logo = await readFile(new URL('../src/components/AlaxeeLogo.vue', import.meta.url), 'utf8')

test('shared logo presents the ALAXEE master brand without the retired Start suffix', () => {
  assert.match(logo, /aria-label="ALAXEE"/)
  assert.match(logo, /class="alaxee-logo__ala">ALA<\/span><span class="alaxee-logo__xee">XEE<\/span>/)
  assert.doesNotMatch(logo, /ALAXEE Start|alaxee-logo__start|>START<|>Start</)
})
