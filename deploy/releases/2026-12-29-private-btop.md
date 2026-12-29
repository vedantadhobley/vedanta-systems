# Public monitor removal on luv

## Deployed release

Source `125e641fc1bf4e8584f9da74a9821eb89475c366` on
`release/2026-12-29-private-btop`. The base is the November release plus
its documentation. This change excludes ongoing interface development.
See the [publication boundary](../../docs/btop.md#publication-boundary).

| Local image tagged with the full source revision | Image ID |
|---|---|
| `vedanta-systems-frontend` | `sha256:7fd9210fe33a33adbce3becbb39a6c43f3e031840ee7b8f6d322083f5dde6dec` |
| `vedanta-systems-api` | `sha256:3360e1c6776cdde2773510d5800a652c7d24cc5db012c5736959076d8e40f502` |

Both images were built from a clean Git archive with the production build
arguments and OCI revision label. The frontend module is `index-DO7Vu6P-.js`, SHA-256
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

## Live acceptance on December 29, 2026

After approval, compared the running images, rollback tags and Compose
inputs. Applied the matching development patch on the clean development
branch. The public containers use the separate release images above.
Retagged each existing Compose alias and recreated only its service with
`--no-deps --no-build --pull never --force-recreate`.

| Service | Start UTC | Container |
|---|---|---|
| API | 09:49:03 | `15d734742c41853917a9be551f02c98f9c5996b15157b5b651e10b49d4d68de5` |
| Frontend | 09:49:05 | `b85d96bebad6c71ef9d16a94895bc64fe117e38ea64007f9dd1cbf7bd8ce9584` |

The API switch closed the existing monitor stream. Found Footy connected
and reported healthy before frontend replacement. Both services matched
their Compose hashes, images, limits, mounts and networks. nginx validation
passed. Neither service restarted or reported an out-of-memory kill.

- Direct Express and nginx checks denied every tested monitor path.
  Anonymous HTTPS checks on both `vedanta.systems` and `www.vedanta.systems`
  returned 404 on the same paths, including health, discovery and streams.
  Both health directories omitted monitoring.
- The home, Workspace, project and Found Footy pages selected the expected
  module. Both public copies matched the image digest above for that file.
  Found Footy connected and reported healthy over SSE on both hosts. The
  API logged a Found Footy broker connection and no monitor connection.
- The dev viewer received a complete synchronized frame for each node.
  The operator-only route guard remains a separate ingress change.
  Found Footy's dev backend already reported degraded before the rollout.
- The observed Found Footy, NATS, telemetry, proxy and development containers
  kept their identities and start times. No DNS, tunnel or data change ran.
  The tests did not exercise a new match event or a physical phone.

## Recovery

Keep the patched API when reverting the frontend. If the old API is essential
for recovery, install and verify the new nginx denial first. Keep the node
list absent and restore the patched API promptly. Never run both November
images together on a public route. For a full revert, close public access
first. Repeat the denial checks after any recovery.
