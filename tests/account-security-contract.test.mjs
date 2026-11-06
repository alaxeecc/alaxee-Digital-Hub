import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const component = await readFile(new URL('../src/components/AccountSecurityPanel.vue', import.meta.url), 'utf8')
const settings = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')

test('account security reads and manages identities through Supabase Auth, not a duplicate app user table', () => {
  assert.ok(component.includes('supabase.auth.getUserIdentities()'))
  assert.ok(component.includes('supabase.auth.linkIdentity('))
  assert.ok(component.includes('supabase.auth.unlinkIdentity(identity)'))
  assert.ok(component.includes('resetPasswordForEmail('))
  assert.doesNotMatch(component, /supabase\\.from\\(/)
})

test('account security supports the selected unified ALAXEE identity providers', () => {
  assert.ok(component.includes("{ id: 'google', label: 'Google'"))
  assert.ok(component.includes("{ id: 'custom:qq', label: 'QQ'"))
  assert.ok(component.includes("{ id: 'custom:wechat', label: '微信'"))
  assert.ok(component.includes('redirectTo:'))
  assert.ok(component.includes('已经属于其他账户'))
})

test('identity removal protects the primary email identity and the final login method', () => {
  assert.ok(component.includes("identity.provider === 'email' || identities.value.length < 2"))
  assert.ok(component.includes('canUnlinkSocialIdentity'))
  assert.ok(component.includes('至少保留一种已关联的登录身份'))
})

test('settings exposes a dedicated account security view without triggering unrelated preference saves', () => {
  assert.ok(settings.includes("id: 'security', title: '账户与安全'"))
  assert.ok(settings.includes('<AccountSecurityPanel />'))
  assert.ok(settings.includes("activeSettingsSection !== 'security'"))
})