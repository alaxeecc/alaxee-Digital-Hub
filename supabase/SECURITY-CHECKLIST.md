# Supabase security verification

Do not deploy to the production domain or invite other people until these checks pass.

1. In Supabase Dashboard → Database → Tables, verify RLS is enabled on all six application tables.
2. In Database → Policies, verify the policies defined by `0001_initial_schema.sql` and `0002_avatars_storage.sql` exist; remove any unexpected permissive policies.
3. Create two test accounts, A and B. Add a private bookmark, todo, and note while signed in as A.
4. Sign in as B and verify the three rows from A are not returned. Try inserting a row with A's `user_id`; the database must reject it.
5. Sign out and verify anonymous requests cannot read profiles, settings, todos, or notes.
6. Enable a public page for A and mark exactly one bookmark public. Verify anonymous access can read only the enabled public page and that one bookmark. Disable the page and verify both become inaccessible anonymously.
7. Verify anonymous users cannot select directly from `bookmarks`; public links are returned only by `get_public_bookmarks(slug)`, which must return rows only when the public page is enabled and each bookmark is marked public. Confirm the function does not return `user_id`.
8. In Supabase Database → API settings, keep automatic exposure of new tables disabled. Grant only the roles and operations that each table requires.

The SQL migration explicitly revokes default table privileges before granting the minimal operations. RLS and SQL grants work together: neither one replaces the other.

9. Verify the `avatars` Storage bucket is private. An owner can read, upload, replace, and remove files only under their own UUID folder. Anonymous visitors can create a signed URL only when the matching public page is enabled; verify the helper function does not grant anonymous direct access to `public_pages.user_id`.
10. Replace an avatar and verify prior versioned avatar files remain in private Storage so an older same-account backup can still restore its avatar reference.

## Avatar Storage migration (`0002_avatars_storage.sql`)

9. Verify the `avatars` Storage bucket remains private. An authenticated owner can read, upload, replace, and remove objects only beneath their own UUID folder.
10. Verify anonymous reads are allowed only for an avatar whose owner's public page is enabled. The Storage policy uses the narrowly scoped `public.avatar_owner_has_public_page(uuid)` security-definer helper so anonymous users do not need direct SELECT permission on `public_pages.user_id`.
11. Verify an anonymous visitor cannot read an avatar while the corresponding public page is disabled, and can create a short-lived signed URL only after the page is enabled.
12. Verify prior versioned avatar files are retained when replacing/removing an avatar, so same-account backups exported earlier do not point to deleted objects.
