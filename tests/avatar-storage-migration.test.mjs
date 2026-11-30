import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const sql = await readFile(new URL('../supabase/migrations/20261108082306_0002_avatars_storage.sql', import.meta.url), 'utf8')

test('avatar bucket is private and restricts image type and file size', () => {
  assert.match(sql, /'avatars',[\s\S]*?false,[\s\S]*?524288/)
  assert.match(sql, /image\/webp/)
  assert.match(sql, /image\/png/)
  assert.match(sql, /image\/jpeg/)
})

test('avatar storage references are accepted by both profile tables', () => {
  assert.match(sql, /alter table public\.profiles drop constraint if exists profiles_avatar_url_check/i)
  assert.match(sql, /alter table public\.public_pages drop constraint if exists public_pages_avatar_url_check/i)
  assert.match(sql, /storage:avatars\//)
})

test('only the owner or visitors to an enabled public page can read its avatar', () => {
  assert.match(sql, /Alaxee avatars read owner or enabled page/)
  assert.match(sql, /auth\.uid\(\).*storage\.foldername/s)
  assert.match(sql, /page\.is_enabled = true/)
})

test('uploads and deletes are scoped to the authenticated user folder', () => {
  assert.match(sql, /Alaxee avatars owner insert/)
  assert.match(sql, /Alaxee avatars owner update/)
  assert.match(sql, /Alaxee avatars owner delete/)
  assert.equal((sql.match(/storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/g) || []).length >= 3, true)
})

test('anonymous avatar reads check public-page status without exposing public_pages.user_id', () => {
  assert.match(sql, /create or replace function public\.avatar_owner_has_public_page\(target_owner_id uuid\)/i)
  assert.match(sql, /security definer[\s\S]*?set search_path = ''[\s\S]*?page\.is_enabled = true/i)
  assert.match(sql, /grant execute on function public\.avatar_owner_has_public_page\(uuid\) to anon, authenticated/i)
  assert.match(sql, /then public\.avatar_owner_has_public_page\(/i)
  assert.doesNotMatch(sql, /grant select \(user_id\) on public\.public_pages to anon/i)
})


test('custom helper function is outside Supabase-managed storage schema', () => {
  assert.doesNotMatch(sql, /create or replace function storage\./i)
  assert.match(sql, /create or replace function public\.avatar_owner_has_public_page/i)
})
