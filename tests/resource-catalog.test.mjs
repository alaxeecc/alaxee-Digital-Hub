import test from 'node:test'
import assert from 'node:assert/strict'
import { PUBLIC_RESOURCES, RESOURCE_CATEGORIES, getResourceCategories, searchPublicResources } from '../src/lib/resource-catalog.mjs'

test('public resource catalog includes ChatGPT as a general conversation entry', () => {
  const chatgpt = PUBLIC_RESOURCES.find((item) => item.id === 'chatgpt')
  assert.ok(chatgpt)
  assert.equal(chatgpt.url, 'https://chatgpt.com/')
  assert.match(chatgpt.description, /历史记录/)
})

test('public resource catalog covers the development services used by Alaxee Start', () => {
  const urls = new Set(PUBLIC_RESOURCES.map((item) => item.url))
  for (const url of [
    'https://github.com/',
    'https://github.com/features/actions',
    'https://dash.cloudflare.com/',
    'https://developers.cloudflare.com/pages/',
    'https://supabase.com/dashboard',
    'https://supabase.com/docs',
  ]) assert.ok(urls.has(url), `missing ${url}`)
})

test('public catalog has unique ids and only safe web URLs', () => {
  const ids = PUBLIC_RESOURCES.map((item) => item.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const item of PUBLIC_RESOURCES) {
    const url = new URL(item.url)
    assert.ok(['http:', 'https:'].includes(url.protocol))
    assert.ok(item.title && item.description && item.category)
  }
})

test('private personal hosts and project identifiers are not embedded in the shared catalog', () => {
  const serialized = JSON.stringify(PUBLIC_RESOURCES)
  assert.doesNotMatch(serialized, /pan\.alaxee\.cc|status\.alaxee\.cc|img\.alaxee\.cc|node\.alaxee\.cc|usage\.alaxee\.cc/)
  assert.doesNotMatch(serialized, /alaxee99\/Alaxee-start|xcvxpallbauhpgigyxeh/)
})

test('resource categories and category filtering are consistent', () => {
  const present = getResourceCategories()
  assert.ok(present.length > 0)
  assert.ok(present.every((category) => RESOURCE_CATEGORIES.includes(category)))
  const cloud = searchPublicResources(PUBLIC_RESOURCES, '', '云平台与部署')
  assert.ok(cloud.length > 0)
  assert.ok(cloud.every((item) => item.category === '云平台与部署'))
})

test('resource search matches title, URL and description', () => {
  assert.ok(searchPublicResources(PUBLIC_RESOURCES, 'ChatGPT').some((item) => item.id === 'chatgpt'))
  assert.ok(searchPublicResources(PUBLIC_RESOURCES, 'supabase.com').some((item) => item.id === 'supabase-dashboard'))
  assert.ok(searchPublicResources(PUBLIC_RESOURCES, 'RLS').some((item) => item.id === 'supabase-docs'))
})
