# Supabase security verification

Do not deploy to the production domain or invite other people until these checks pass.

1. In Supabase Dashboard → Database → Tables, verify RLS is enabled on all six application tables.
2. In Database → Policies, verify only the policies defined by `0001_initial_schema.sql` exist.
3. Create two test accounts, A and B. Add a private bookmark, todo, and note while signed in as A.
4. Sign in as B and verify the three rows from A are not returned. Try inserting a row with A's `user_id`; the database must reject it.
5. Sign out and verify anonymous requests cannot read profiles, settings, todos, or notes.
6. Enable a public page for A and mark exactly one bookmark public. Verify anonymous access can read only the enabled public page and that one bookmark. Disable the page and verify both become inaccessible anonymously.
7. Verify anonymous users cannot select directly from `bookmarks`; public links are returned only by `get_public_bookmarks(slug)`, which must return rows only when the public page is enabled and each bookmark is marked public. Confirm the function does not return `user_id`.
8. In Supabase Database → API settings, keep automatic exposure of new tables disabled. Grant only the roles and operations that each table requires.

The SQL migration explicitly revokes default table privileges before granting the minimal operations. RLS and SQL grants work together: neither one replaces the other.
