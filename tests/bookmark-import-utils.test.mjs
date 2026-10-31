import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPrivateBookmarkRows, normalizeBookmarkImportUrl, parseBookmarkImportDocument } from '../src/lib/bookmark-import-utils.mjs'

const validDocument = {
  format: 'alaxee-bookmarks',
  version: 1,
  title: '我的私人书签',
  bookmarks: [
    { title: 'Pan', url: 'https://pan.alaxee.cc/', icon: '📁', category: '个人服务' },
    { title: 'GitHub 仓库', url: 'https://github.com/alaxee99/Alaxee-start', icon: '🐙', category: '项目与代码' },
  ],
}

test('parses a valid Alaxee bookmark document', () => {
  const result = parseBookmarkImportDocument(JSON.stringify(validDocument))
  assert.equal(result.bookmarks.length, 2)
  assert.equal(result.bookmarks[0].title, 'Pan')
})

test('rejects invalid document formats and unsupported URL protocols', () => {
  assert.throws(() => parseBookmarkImportDocument('{bad json'), /JSON/)
  assert.throws(() => parseBookmarkImportDocument({ format: 'other', version: 1, bookmarks: [] }), /版本/)
  assert.throws(() => parseBookmarkImportDocument({ ...validDocument, bookmarks: [{ title: 'bad', url: 'javascript:alert(1)' }] }), /HTTP 或 HTTPS/)
})

test('normalizes safe URLs and refuses credentials or non-web protocols', () => {
  assert.equal(normalizeBookmarkImportUrl('https://EXAMPLE.com/path/'), 'https://example.com/path')
  assert.equal(normalizeBookmarkImportUrl('javascript:alert(1)'), '')
  assert.equal(normalizeBookmarkImportUrl('https://user:pass@example.com'), '')
})

test('deduplicates duplicate URLs inside the imported document', () => {
  const result = parseBookmarkImportDocument({ ...validDocument, bookmarks: [
    ...validDocument.bookmarks,
    { title: 'Pan duplicate', url: 'https://pan.alaxee.cc', icon: 'x', category: '其他' },
  ] })
  assert.equal(result.bookmarks.length, 2)
})

test('rejects a document containing too many bookmarks or invalid fields', () => {
  assert.throws(() => parseBookmarkImportDocument({ ...validDocument, bookmarks: Array.from({ length: 201 }, (_, i) => ({ title: `L${i}`, url: `https://example.com/${i}` })) }), /最多允许导入/)
  assert.throws(() => parseBookmarkImportDocument({ ...validDocument, bookmarks: [{ title: '', url: 'https://example.com' }] }), /名称为空/)
})

test('builds user-scoped rows and always forces imported bookmarks to private', () => {
  const malicious = [{ ...validDocument.bookmarks[0], user_id: 'another-user', is_public: true }]
  const rows = buildPrivateBookmarkRows([], malicious, 'current-user')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].user_id, 'current-user')
  assert.equal(rows[0].is_public, false)
  assert.equal(rows[0].sort_order, 0)
})

test('does not add URLs already present in the user account', () => {
  const rows = buildPrivateBookmarkRows([{ url: 'https://pan.alaxee.cc', sort_order: 4 }], validDocument.bookmarks, 'current-user')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].title, 'GitHub 仓库')
  assert.equal(rows[0].sort_order, 5)
})

test('private import ignores incoming owner and visibility metadata', () => {
  const document = { ...validDocument, bookmarks: [{ ...validDocument.bookmarks[0], user_id: 'attacker', is_public: true }] }
  const parsed = parseBookmarkImportDocument(document)
  const [row] = buildPrivateBookmarkRows([], parsed.bookmarks, 'actual-owner')
  assert.equal(row.user_id, 'actual-owner')
  assert.equal(row.is_public, false)
})
