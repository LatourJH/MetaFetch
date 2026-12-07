# MetaFetch Zotero Plugin

MetaFetch imports federal legal references into Zotero. Version 0.2.0 supports eCFR provisions and published Federal Register documents.

## Import sources

In Zotero, choose **Tools > Import eCFR or Federal Register document…**. Paste one of these:

- An eCFR current or dated Part/section URL, such as `https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-89/section-89.105`.
- A Federal Register document number, such as `2024-10381` or `E9-20169`, or its FederalRegister.gov document URL.

For eCFR, MetaFetch reads the current title index only when needed and then requests the focused ancestry for the requested Part or section. A dated eCFR import takes one ancestry request; a current import takes the title index plus one ancestry request. It does not download a title's XML or fetch full text.

For a Federal Register document, MetaFetch makes one document-number API request and asks only for the fields used in the Zotero record. It does not search broadly, fetch the document body, or download the PDF. The importer stores the official GovInfo PDF link and the FederalRegister.gov metadata page. FederalRegister.gov describes its HTML/XML rendition as informational and recommends verifying legal citations against the official Federal Register PDF; see the [Federal Register legal-status notice](https://www.federalregister.gov/reader-aids/developer-resources/rest-api).

MetaFetch previews the returned metadata and saves an item only after confirmation. It uses Zotero's Statute item type with `Type: regulation` in Extra for rules and proposed rules; other Federal Register document types are marked as reports and retain the source type in Extra. This mapping is a practical starting point, and citation-style output still needs review in Zotero.

## Privacy and capabilities

Requests happen only after the user invokes the importer and supplies a source URL or Federal Register document number. eCFR requests go to `www.ecfr.gov`; Federal Register requests go to `www.federalregister.gov`. Both are public HTTPS sources. The Federal Register API does not require an API key, and its [REST API documentation](https://www.federalregister.gov/reader-aids/developer-resources/rest-api) describes requesting selected fields to reduce transfer size and round trips.

MetaFetch does not send Zotero library data, notes, attachments, credentials, or API keys. It does not use analytics, download full document text or PDFs, or run a background updater. It saves the structured metadata only after the user confirms the preview.

## Zotero Plugins Atlas checklist

Atlas's code grade can reach A; A+ also requires Atlas's live test in a fresh Zotero profile. The 0.2.0 local check returned **B** because Atlas did not identify `www.ecfr.gov` or `www.federalregister.gov` in its host table; it reported no powerful capabilities. It also confirmed that the release-shaped package lacks the update address needed for installation. See [the internal preflight checklist](docs/atlas-preflight.md).

The public, line-specific checklist is generated after submission of a GitHub repository containing a release `.xpi`. The repository, production update manifest, public submission, and Atlas live test remain release gates.

## Project layout

```text
manifest.json                  Zotero add-on identity and compatibility range
bootstrap.js                   Zotero lifecycle, menu, and source selection
src/ecfr-api.js                eCFR URL parsing, focused API requests, field mapping
src/federal-register-api.js    Federal Register lookup, metadata, and field mapping
locale/en-US/metafetch.ftl     Tools menu label
scripts/build-xpi.ps1          Builds a portable .xpi without npm
scripts/build-qa-xpi.ps1       Makes a local-only copy with a loopback updater URL
scripts/install-dev.ps1        Points a Zotero profile at this source directory
docs/atlas-preflight.md        Internal Atlas code and live-test checklist
```

## Development setup

The plugin has no runtime dependencies. The build script uses PowerShell and .NET ZIP support. Node and npm are needed only for the optional Atlas analyzer.

### Run the plugin from source

1. In Zotero, open **Help > Troubleshooting Information > Show Profile Directory** and copy the profile folder path.
2. Close Zotero.
3. From PowerShell, run this command from the project folder, replacing the example path with your profile path:

   ```powershell
   .\scripts\install-dev.ps1 -ProfilePath 'C:\Users\you\AppData\Roaming\Zotero\Zotero\Profiles\your-profile'
   ```

4. For the first source proxy in a profile, Zotero's development instructions say to open that profile's `prefs.js`, remove the lines containing `extensions.lastAppBuildId` and `extensions.lastAppVersion`, save, and restart Zotero. Make a copy of `prefs.js` first. This is a one-time refresh.
5. Restart Zotero and check **Tools > Add-ons** for MetaFetch. The import command appears under **Tools**.

After edits, restart Zotero to reload plugin code. If Zotero appears to use cached code, launch it with `-purgecaches` as described in Zotero's plugin development documentation.

### Build an XPI

From PowerShell in the project folder:

```powershell
.\scripts\build-xpi.ps1
```

The XPI is written to `dist\MetaFetch-0.2.0.xpi`. It is not installable as a release because the project does not yet have a permanent repository or hosted `updates.json` for `applications.zotero.update_url`. Before distribution, choose the permanent plugin ID and repository, publish the update manifest and XPI, then set the production update URL in `manifest.json`.

For a disposable local profile only, build a QA copy after the release-shaped XPI:

```powershell
.\scripts\build-qa-xpi.ps1
```

This creates `dist\MetaFetch-QA-0.2.0.xpi` with a loopback-only updater URL to satisfy Zotero's installer. Do not distribute the QA package.

## Verified and pending work

- The eCFR path was smoke-tested in a disposable Zotero 10.0.10 profile with a test-only package. The imported test record was 14 C.F.R. § 89.105.
- The 0.1.1 packaged build was checked for its localized Tools menu label in Zotero 10.0.10.
- Federal Register support in 0.2.0 passed the local Atlas code check (grade B, with no powerful capabilities flagged) and still needs a disposable-profile runtime check.
- The plugin currently does not attach PDFs or full text, search by free-text citation, import batches, or detect duplicate records.
