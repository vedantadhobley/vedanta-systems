# Public monitor removal on luv

## Candidate

Source `125e641fc1bf4e8584f9da74a9821eb89475c366` on
`release/2026-12-29-private-btop`. The base is the November release plus
its documentation. This change excludes ongoing interface development.
See the [publication boundary](../../docs/btop.md#publication-boundary).

| Local image tagged with the full source revision | Image ID |
|---|---|
| `vedanta-systems-frontend` | `sha256:7fd9210fe33a33adbce3becbb39a6c43f3e031840ee7b8f6d322083f5dde6dec` |
| `vedanta-systems-api` | `sha256:3360e1c6776cdde2773510d5800a652c7d24cc5db012c5736959076d8e40f502` |

Build from a clean Git archive. Keep the existing production build arguments
and OCI revision label. The frontend module is `index-DO7Vu6P-.js`, SHA-256
`ef37195d83cfff8ba87963708600186667e96156b47ca5c9b7fd1d780c8141d6`.
The only runtime declaration change removes `BTOP_NODES` from the API.
The previous release used `03615950cc1640fe8affdfc6b8312590d9c73f5e`
for both services. Preserve both versioned images.

## Isolated acceptance

- nginx validation, TypeScript build and asset inspection passed. Chromium
  and WebKit loaded Workspace and the project links without monitor cells,
  node labels or monitor requests.
- The [HTTP regression](../../tests/check-btop-private.mjs) passed against
  nginx and directly against Express. Even with an inventory present,
  production and an empty environment selector denied all monitor reads.
  The development API returned its inventory without cross-origin read access.
- A disposable broker showed only the Found Footy production subscription.
  Its browser event stream connected. The btop, credential and Found Footy
  suites passed, including the broker disconnect and recovery case.
- Both mixed pairs denied monitor discovery, health and streams. The previous
  API still advertises the endpoints in its global health response. The old
  browser bundle still requests them.

## Promotion and recovery

After approval, compare the running images, Compose declarations and private
inputs. Switch the API first to end old streams and remove health listings.
Check Found Footy health and event delivery, then replace the frontend.
Use the exact images above and each existing Compose alias. Recreate one
service at a time with `--no-deps --no-build --pull never`. Check both
public hostnames, module bytes, private feeds and unrelated service identity.

Keep the patched API when reverting the frontend. If the old API is essential
for recovery, install and verify the new nginx denial first. Keep the node
list absent and restore the patched API promptly. Never run both November
images together on a public route. For a full revert, close public access
first. Repeat the denial checks after any recovery.
