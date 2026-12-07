/* MetaFetch Zotero plugin entry point. */

var metaFetchMenuRegistration = null;
var metaFetchPluginID = "metafetch@local.invalid";
var metaFetchMainWindow = null;
var metaFetchL10nResource = "metafetch.ftl";

function metaFetchSourceForInput(input) {
  if (!/^https?:\/\//i.test(input)) return "federal-register";
  var url;
  try {
    url = new URL(input);
  } catch (_error) {
    throw new Error("That does not look like a valid URL.");
  }
  if (url.protocol !== "https:") throw new Error("Please use an HTTPS page URL.");
  var hostname = url.hostname.toLowerCase();
  if (hostname === "ecfr.gov" || hostname === "www.ecfr.gov") return "ecfr";
  if (hostname === "federalregister.gov" || hostname === "www.federalregister.gov") return "federal-register";
  throw new Error("Use an eCFR page or a Federal Register document URL.");
}

function startup({ id, rootURI }) {
  metaFetchPluginID = id;
  metaFetchMainWindow = Zotero.getMainWindow();
  metaFetchMainWindow.MozXULElement.insertFTLIfNeeded(metaFetchL10nResource);

  // Keep each source connector separate from this UI/lifecycle file.
  var apiScope = {
    Zotero,
    Services,
    URL: Zotero.getMainWindow().URL,
  };
  Services.scriptloader.loadSubScript(
    rootURI + "src/ecfr-api.js",
    apiScope,
    "UTF-8"
  );
  Services.scriptloader.loadSubScript(
    rootURI + "src/federal-register-api.js",
    apiScope,
    "UTF-8"
  );

  metaFetchMenuRegistration = Zotero.MenuManager.registerMenu({
    menuID: "metafetch-import-legal-document",
    pluginID: metaFetchPluginID,
    target: "main/menubar/tools",
    menus: [
      {
        menuType: "menuitem",
        l10nID: "metafetch-import-legal-document",
        onCommand: async (event, context) => {
          var win = context && context.window;
          if (!win && event && event.target && event.target.ownerDocument) {
            win = event.target.ownerDocument.defaultView;
          }
          win = win || Zotero.getMainWindow();

          var input = { value: "" };
          var accepted = Services.prompt.prompt(
            win,
            "MetaFetch",
            "Paste an eCFR Part or section URL, a Federal Register document number (for example, 2024-10381), or a Federal Register document URL. MetaFetch requests public metadata from www.ecfr.gov or www.federalregister.gov; it does not send your Zotero library data.",
            input,
            null,
            {}
          );
          if (!accepted || !input.value.trim()) return;

          try {
            var inputValue = input.value.trim();
            var source = metaFetchSourceForInput(inputValue);
            var connector = source === "ecfr" ? apiScope.MetaFetchECFR : apiScope.MetaFetchFederalRegister;
            var record = await connector.fetchRecord(inputValue);
            var preview = connector.formatPreview(record);
            var reviewTitle = source === "ecfr" ? "Review eCFR item" : "Review Federal Register item";
            if (!Services.prompt.confirm(win, reviewTitle, preview)) return;

            var item = connector.createZoteroItem(record);
            await item.saveTx();
            Services.prompt.alert(
              win,
              "MetaFetch",
              "Added the legal reference to your personal Zotero library."
            );
          } catch (error) {
            Zotero.logError(error);
            Services.prompt.alert(
              win,
              "MetaFetch could not import this legal document",
              error && error.message ? error.message : String(error)
            );
          }
        },
      },
    ],
  });
}

function shutdown() {
  if (metaFetchMenuRegistration) {
    Zotero.MenuManager.unregisterMenu(metaFetchMenuRegistration);
    metaFetchMenuRegistration = null;
  }
  if (metaFetchMainWindow) {
    var localizationLink = metaFetchMainWindow.document.querySelector(
      'link[rel="localization"][href="' + metaFetchL10nResource + '"]'
    );
    if (localizationLink) localizationLink.remove();
    metaFetchMainWindow = null;
  }
}

function install() {}
function uninstall() {}
