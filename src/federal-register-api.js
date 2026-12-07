/* Federal Register document lookup and Zotero field mapping. */
var MetaFetchFederalRegister = (function () {
  "use strict";

  var DOCUMENT_NUMBER_PATTERN = /^(?:(?:19|20)\d{2}|\d{2})-\d{1,6}$|^E\d{1,2}-\d{1,6}$/i;
  var FIELDS = [
    "abstract",
    "action",
    "agencies",
    "citation",
    "cfr_references",
    "comments_close_on",
    "document_number",
    "effective_on",
    "end_page",
    "html_url",
    "pdf_url",
    "publication_date",
    "regulation_id_numbers",
    "start_page",
    "title",
    "type",
    "volume",
  ];

  function parseDocumentNumber(input) {
    var value = String(input || "").trim();
    if (DOCUMENT_NUMBER_PATTERN.test(value)) return value.toUpperCase();

    if (!/^https:\/\//i.test(value)) {
      throw new Error("Enter a Federal Register document number, such as 2024-10381, or its HTTPS document URL.");
    }

    var url;
    try {
      url = new URL(value);
    } catch (_error) {
      throw new Error("That does not look like a valid Federal Register URL.");
    }
    if (url.protocol !== "https:" || !["federalregister.gov", "www.federalregister.gov"].includes(url.hostname.toLowerCase())) {
      throw new Error("Please use a document hosted on https://www.federalregister.gov.");
    }

    var segments;
    try {
      segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    } catch (_error) {
      throw new Error("The Federal Register URL contains an invalid encoded path segment.");
    }

    var documentNumber = segments.map(function (segment) {
      return segment.replace(/\.json$/i, "");
    }).find(function (segment) {
      return DOCUMENT_NUMBER_PATTERN.test(segment);
    });
    if (!documentNumber) {
      throw new Error("The Federal Register URL needs to identify a published document by its document number.");
    }
    return documentNumber.toUpperCase();
  }

  function parseJSONResponse(response) {
    if (response.status < 200 || response.status >= 300) {
      if (response.status === 404) {
        throw new Error("The Federal Register API could not find that document number.");
      }
      throw new Error("The Federal Register request failed with HTTP " + response.status + ".");
    }
    if (response.response && typeof response.response === "object") return response.response;
    var text = response.responseText || response.response || "";
    return typeof text === "string" ? JSON.parse(text) : text;
  }

  async function requestDocument(documentNumber) {
    var url = "https://www.federalregister.gov/api/v1/documents/" +
      encodeURIComponent(documentNumber) + ".json?" +
      FIELDS.map(function (field) {
        return "fields%5B%5D=" + encodeURIComponent(field);
      }).join("&");
    var response = await Zotero.HTTP.request("GET", url, {
      responseType: "json",
      timeout: 30000,
    });
    return parseJSONResponse(response);
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function normalizeList(value) {
    if (value == null) return [];
    var values = Array.isArray(value) ? value : [value];
    return values.map(function (entry) {
      if (entry && typeof entry === "object") {
        return cleanText(entry.name || entry.raw_name || entry.title || "");
      }
      return cleanText(entry);
    }).filter(Boolean);
  }

  function formatCFRReferences(references) {
    if (!Array.isArray(references)) return normalizeList(references);
    return references.map(function (reference) {
      if (!reference || typeof reference !== "object") return cleanText(reference);
      var title = reference.title == null ? "" : String(reference.title);
      var part = reference.part == null ? "" : String(reference.part);
      var section = reference.section == null ? "" : String(reference.section);
      if (title && part && section) return title + " C.F.R. § " + part + "." + section;
      if (title && part) return title + " C.F.R. part " + part;
      return cleanText(reference.citation || reference.name || "");
    }).filter(Boolean);
  }

  function validateHTTPSURL(value, label) {
    if (!value) return "";
    var url;
    try {
      url = new URL(value);
    } catch (_error) {
      throw new Error("The Federal Register API returned an invalid " + label + " URL.");
    }
    if (url.protocol !== "https:") {
      throw new Error("The Federal Register API returned a non-HTTPS " + label + " URL.");
    }
    return url.href;
  }

  async function fetchRecord(input) {
    var requestedNumber = parseDocumentNumber(input);
    var data = await requestDocument(requestedNumber);
    var document = Array.isArray(data) ? data[0] : data;
    if (!document || typeof document !== "object") {
      throw new Error("The Federal Register API returned no document record.");
    }

    var documentNumber = cleanText(document.document_number || requestedNumber);
    if (documentNumber.toUpperCase() !== requestedNumber.toUpperCase()) {
      throw new Error("The Federal Register API returned a different document number than requested.");
    }
    var title = cleanText(document.title);
    var publicationDate = cleanText(document.publication_date);
    if (!title) throw new Error("The Federal Register API did not provide a document title.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(publicationDate)) {
      throw new Error("The Federal Register API did not provide a valid publication date.");
    }

    var agencies = normalizeList(document.agency_names || document.agencies);
    var cfrReferences = formatCFRReferences(document.cfr_references);
    var pageStart = cleanText(document.start_page);
    var pageEnd = cleanText(document.end_page);
    var pageRange = pageStart;
    if (pageStart && pageEnd && pageEnd !== pageStart) pageRange += "–" + pageEnd;

    return {
      documentNumber: documentNumber,
      title: title,
      type: cleanText(document.type) || "Federal Register document",
      action: cleanText(document.action),
      abstract: cleanText(document.abstract),
      publicationDate: publicationDate,
      effectiveOn: cleanText(document.effective_on),
      commentsCloseOn: cleanText(document.comments_close_on),
      citation: cleanText(document.citation),
      volume: cleanText(document.volume),
      pageRange: pageRange,
      agencies: agencies,
      cfrReferences: cfrReferences,
      regulationIDNumbers: normalizeList(document.regulation_id_numbers),
      htmlURL: validateHTTPSURL(document.html_url, "Federal Register page"),
      pdfURL: validateHTTPSURL(document.pdf_url, "official PDF"),
    };
  }

  function formatPreview(record) {
    var lines = [
      "Create this Zotero legal reference?",
      "",
      record.title,
      "Document type: " + record.type,
      "Federal Register document number: " + record.documentNumber,
    ];
    if (record.citation) lines.push("Citation: " + record.citation);
    lines.push("Published: " + record.publicationDate);
    if (record.agencies.length) lines.push("Agency: " + record.agencies.join("; "));
    if (record.action) lines.push("Action: " + record.action);
    if (record.effectiveOn) lines.push("Effective: " + record.effectiveOn);
    if (record.commentsCloseOn) lines.push("Comments close: " + record.commentsCloseOn);
    if (record.cfrReferences.length) lines.push("CFR references: " + record.cfrReferences.join("; "));
    if (record.abstract) {
      var abstract = record.abstract.length > 700 ? record.abstract.slice(0, 697) + "…" : record.abstract;
      lines.push("", "Abstract: " + abstract);
    }
    if (record.pdfURL) lines.push("", "Official GovInfo PDF: " + record.pdfURL);
    if (record.htmlURL) lines.push("Federal Register metadata page: " + record.htmlURL);
    lines.push(
      "",
      "FederalRegister.gov describes its HTML/XML rendition as informational. Verify legal citations against the official Federal Register PDF."
    );
    return lines.join("\n");
  }

  function createZoteroItem(record) {
    var item = new Zotero.Item("statute");
    item.libraryID = Zotero.Libraries.userLibraryID;
    item.setField("nameOfAct", record.title);
    item.setField("code", "Federal Register");
    if (record.volume) item.setField("codeVolume", record.volume);
    if (record.pageRange) item.setField("codePages", record.pageRange);
    if (record.abstract) item.setField("abstractNote", record.abstract);
    if (record.pdfURL || record.htmlURL) item.setField("url", record.pdfURL || record.htmlURL);
    item.setField("accessDate", new Date().toISOString().slice(0, 10));

    var isRegulation = /^(rule|proposed rule)$/i.test(record.type);
    var extra = [
      "Type: " + (isRegulation ? "regulation" : "report"),
      "Issued: " + record.publicationDate,
      "Number: " + record.documentNumber,
    ];
    if (!isRegulation) extra.push("Report Type: " + record.type);
    if (record.citation) extra.push("Federal Register citation: " + record.citation);
    if (record.action) extra.push("Action: " + record.action);
    if (record.effectiveOn) extra.push("Effective date: " + record.effectiveOn);
    if (record.commentsCloseOn) extra.push("Comment deadline: " + record.commentsCloseOn);
    if (record.agencies.length) extra.push("Agencies: " + record.agencies.join("; "));
    if (record.cfrReferences.length) extra.push("CFR references: " + record.cfrReferences.join("; "));
    if (record.regulationIDNumbers.length) extra.push("RINs: " + record.regulationIDNumbers.join("; "));
    if (record.htmlURL) extra.push("Federal Register page: " + record.htmlURL);
    if (record.pdfURL) extra.push("Official PDF: " + record.pdfURL);
    item.setField("extra", extra.join("\n"));
    item.addTag("MetaFetch:FederalRegister");
    return item;
  }

  return {
    parseDocumentNumber: parseDocumentNumber,
    fetchRecord: fetchRecord,
    formatPreview: formatPreview,
    createZoteroItem: createZoteroItem,
  };
})();
