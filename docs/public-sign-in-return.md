# Public-page sign-in return navigation

This implementation only supplies a navigation hint to the Portal. It is not authentication, does not share credentials or tokens, and must never be used as an OAuth callback.

## Release contract

- Keep production disabled. Both the loader and the helper require the exact page-level meta opt-in `swa-public-return-context=enabled`; no existing HTML page is enabled by this PR.
- Portal PR #177 must be reconciled, validated and deployed before the staging opt-in is exercised. Its receiver independently validates the same host, path, query and fragment policy.
- Test actual Entra sign-in, return choice, cancellation, account isolation, storage-disabled browsers and mobile/desktop accessibility. Separately gated property-session and coordinated-logout features remain unchanged.
- Only after passing those gates and approving rollout may the public navigation hint be enabled. No assumption is made that Docusaurus or every other Academy property imports the compatibility loader.

Run `npm run validate:sign-in-return` for synthetic URL and navigation cases. These tests are not live identity acceptance.

## Superseded public navigation implementation

Website PR #148 originally proposed a separate unconditional sign-in URL rewrite in the shared UI. The merged #149 implementation replaces that approach with an exact host allowlist and explicit opt-in. Do not restore the old broad domain-family match or independently modify the shared sign-in destination. The remaining #148 changes are integration regression tests only, covering default-disabled shared loading, one helper injection, unsafe context cleanup, and the ownership of same-origin BFF login and account actions. Run `npm test --prefix tests/shell-dom` with the existing locked dependencies. Real Portal and Entra acceptance remain required before any activation.
