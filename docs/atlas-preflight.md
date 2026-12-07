# Zotero Plugins Atlas preflight

This is MetaFetch's internal pre-release checklist based on the [public Atlas developer guide](https://zoteroplugins.org/developers). It is not a replacement for the exact public checklist generated for a listed plugin.

| Atlas area | Current state | Evidence or remaining work |
| --- | --- | --- |
| Code transparency | Readable JavaScript; the XPI is built from the project source. | Atlas analyzer 0.13.1 checked 0.2.0 locally and returned B, with no capabilities flagged. The package SHA-256 prefix was `6200b64f0dd2`. |
| Network destinations | On explicit import, eCFR requests go to `https://www.ecfr.gov`; Federal Register metadata requests go to `https://www.federalregister.gov`. | Atlas did not identify either API host in its host table, producing a medium concern and the B grade. The Federal Register connector performs one document-number GET with a selected field list. It stores the official PDF URL returned by the API but does not fetch that PDF. |
| Data sent | The user enters a public regulation URL or Federal Register document number. | The prompt names the public API hosts and says Zotero library data is not sent. No packet capture has been taken for either flow. |
| Powerful capabilities | The previous Atlas check flagged no powerful capabilities. | Zotero writes one item only after the user confirms the preview. Re-review if capabilities are added. |
| Zotero compatibility | Manifest targets Zotero 10.0.x. | The release-shaped XPI is not installable because `applications.zotero.update_url` is missing. The earlier QA install used a test-only XPI copy with a loopback updater URL and a separate empty data folder. Add a production update URL, then install and exercise the exact release XPI in Zotero 10. |
| Menu localization | The Tools command displayed `Import eCFR regulation…` in Zotero 10.0.10 after 0.1.1. | Version 0.2.0 changes the menu label to cover both sources. Verify the updated label and the Federal Register workflow in the disposable profile. |
| Legal metadata | eCFR and Federal Register fields are saved to Zotero Statute items with Extra field overrides for CSL `regulation` or `report`. | eCFR §89.105 imported successfully in the earlier runtime check. Review Federal Register item fields and citation-style output during the 0.2.0 runtime check. The Federal Register HTML/XML display is informational; the official PDF link is preserved for verification. |
| Dependencies and setup | No plugin runtime dependencies, API key, account, or separate software. | Build uses PowerShell/.NET. The optional Atlas analyzer command uses `npx`. |
| Public checklist | The plugin has not been submitted to Atlas. | Atlas creates the plugin-specific line checklist after submission with a GitHub repository containing a release `.xpi`. Publish the repository/release before submission, then work through its generated items. |

## Release gate

1. Establish the public repository and permanent plugin ID; host a valid `updates.json` and release XPI, then set `applications.zotero.update_url`. Do not distribute QA packages with the `127.0.0.1:1` updater URL.
2. Build 0.2.0 from the release source and run the official Atlas checker on that exact file. The local result is B because the host table does not identify `www.ecfr.gov` and `www.federalregister.gov`; no powerful capabilities were flagged. Reassess findings after Atlas updates its host table or reviews the plugin.
3. Install the exact QA package in a fresh disposable Zotero 10 profile. Verify startup, the Tools command, an eCFR import, a Federal Register import, and observed network traffic. The 0.2.0 feature has not yet had this runtime check.
4. Submit the GitHub repository with a release `.xpi`; Atlas says it creates the public checklist after submission. Work through the line-specific checklist and follow-up card against the published release.
5. A+ requires Atlas's live test; source review alone cannot establish it.
