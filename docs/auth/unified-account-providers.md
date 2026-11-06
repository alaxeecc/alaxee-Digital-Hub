# ALAXEE unified account identity providers

## Identity model

- The canonical ALAXEE user identifier is the Supabase Auth auth.users.id.
- Product data remains owned by that same user ID through each product's existing or future row-level security policies.
- Login methods are Supabase Auth identities attached to one user. This feature does not create a second application-level user table.
- Linking must be initiated from an already authenticated ALAXEE session. If a provider identity belongs to another user, linking must fail; never merge accounts based only on matching email or display name.
- Supabase currently requires at least two linked identities to unlink one. The UI keeps the email identity as the primary recovery route and only exposes unlink actions for social identities.

## Supabase Auth prerequisites

1. Enable **Enable Manual Linking** in the project's Auth settings. Supabase documents manual linking as a Beta feature.
2. Configure the built-in Google provider with an OAuth client ID and client secret in Supabase Auth. Never put the client secret in this repository or a browser extension.
3. Create and enable custom OAuth providers using these exact identifiers: `custom:qq` and `custom:wechat`.
4. Register each provider's Supabase Auth callback URL in its developer console. Use the callback URL displayed by the Supabase Dashboard; for standard hosted projects it is normally `https://<project-ref>.supabase.co/auth/v1/callback`.
5. Add the ALAXEE website routes and required browser-extension redirect URLs to Supabase Auth's allowed redirect URL list.

## QQ and WeChat verification gate

QQ and WeChat use custom OAuth2 provider identifiers. Before enabling either provider for real users, verify its authorization endpoint, token exchange, stable subject identifier, user-info response shape, callback-domain restrictions, and PKCE behavior with a dedicated test identity. Some regional providers do not return an email address; configure an email-optional provider only when the stable provider subject is verified and mapped correctly.

Do not assume that a successful consent screen means the identity was linked. After callback, reload the authenticated user's identity list and verify that the expected provider identity is attached to the same auth.users.id.

## Browser extension follow-up

ALAXEE Proxy will use the Edge extension identity flow and the same Supabase Auth project. Keep provider secrets in Supabase configuration, not in the extension bundle. The extension should receive only the signed-in user's session and use publishable client configuration.
