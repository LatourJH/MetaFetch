/* eCFR retrieval and Zotero field mapping. Kept separate from bootstrap.js. */
var MetaFetchECFR = (function () {
  "use strict";

  function parsePageURL(input) {
    var url;
    try {
      url = new URL(input);
    } catch (_error) {
      throw new Error("That does not look like a valid eCFR URL.");
    }

    if (url.protocol !== "https:" || !["ecfr.gov", "www.ecfr.gov"].includes(url.hostname)) {
      throw new Error("Please use a page hosted on https://www.ecfr.gov.");
    }

    var segments;
    try {
      segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    } catch (_error) {
      throw new Error("The eCFR URL contains an invalid encoded path segment.");
    }
    var version = segments[0];
    if (version !== "current" && !/^\d{4}-\d{2}-\d{2}$/.test(version || "")) {
      throw new Error("Use an eCFR current page or a dated point-in-time page.");
    }
    if (version !== "current") {
      var versionDate = new Date(version + "T00:00:00Z");
      if (isNaN(versionDate.getTime()) || versionDate.toISOString().slice(0, 10) !== version) {
        throw new Error("The date in that eCFR URL is not a valid calendar date.");
      }
    }

    var titleMatch = segments.map(function (segment) { return /^title-(\d+)$/i.exec(segment); })
      .find(function (match) { return !!match; });
    var partMatch = segments.map(function (segment) { return /^part-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)$/i.exec(segment); })
      .find(function (match) { return !!match; });
    var sectionMatch = segments.map(function (segment) { return /^section-(.+)$/i.exec(segment); })
      .find(function (match) { return !!match; });
    if (!titleMatch || !partMatch) {
      throw new Error("The URL needs to identify a CFR title and part.");
    }

    var titleNumber = String(Number(titleMatch[1]));
    if (Number(titleNumber) < 1 || Number(titleNumber) > 50) {
      throw new Error("The CFR title number must be between 1 and 50.");
    }

    var partNumber = partMatch[1];
    var sectionNumber = sectionMatch ? sectionMatch[1] : "";
    if (sectionNumber && !/^\d+(?:\.[A-Za-z0-9]+)*(?:\([A-Za-z0-9]+\))*(?:-[A-Za-z0-9]+)*$/.test(sectionNumber)) {
      throw new Error("The section number in that URL is not in a format MetaFetch recognizes yet.");
    }

    return {
      version: version,
      titleNumber: titleNumber,
      partNumber: partNumber,
      sectionNumber: sectionNumber,
      canonicalURL: url.origin + url.pathname,
    };
  }

  function parseJSONResponse(response) {
    if (response.status < 200 || response.status >= 300) {
      throw new Error("The eCFR request failed with HTTP " + response.status + ".");
    }
    if (response.response && typeof response.response === "object") return response.response;
    var text = response.responseText || response.response || "";
    return typeof text === "string" ? JSON.parse(text) : text;
  }

  async function requestTitleIndex() {
    var response = await Zotero.HTTP.request("GET", "https://www.ecfr.gov/api/versioner/v1/titles.json", {
      responseType: "json",
      timeout: 30000,
    });
    return parseJSONResponse(response);
  }

  async function requestAncestry(asOfDate, titleNumber, partNumber, sectionNumber) {
    var query = "part=" + encodeURIComponent(partNumber);
    if (sectionNumber) query += "&section=" + encodeURIComponent(sectionNumber);
    var url = "https://www.ecfr.gov/api/versioner/v1/ancestry/" +
      encodeURIComponent(asOfDate) + "/title-" + encodeURIComponent(titleNumber) + ".json?" + query;
    var response = await Zotero.HTTP.request("GET", url, {
      responseType: "json",
      timeout: 30000,
    });
    return parseJSONResponse(response);
  }

  function findAncestor(ancestry, expectedType, expectedIdentifier) {
    var ancestors = ancestry && Array.isArray(ancestry.ancestors) ? ancestry.ancestors : [];
    return ancestors.find(function (node) {
      return node.type === expectedType && String(node.identifier) === expectedIdentifier;
    }) || null;
  }

  function nodeLabel(node) {
    if (!node) return "";
    return String(node.label_description || node.name || node.heading || node.label || "")
      .replace(/\s+/g, " ").trim();
  }

  function simplifyPartHeading(heading) {
    return heading
      .replace(/^PART\s+\S+\s*[\u2010-\u2015-]\s*/i, "")
      .replace(/^PART\s+/i, "")
      .trim();
  }

  function simplifySectionHeading(heading, sectionNumber) {
    var escaped = sectionNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return heading.replace(new RegExp("^\\s*(?:\\u00A7\\s*)?" + escaped + "\\s*[\\u2010-\\u2015-]?\\s*", "i"), "").trim();
  }

  async function fetchRecord(input) {
    var citation = parsePageURL(input);
    var asOfDate = citation.version;

    if (asOfDate === "current") {
      var titleIndex = await requestTitleIndex();
      var titleRecord = (titleIndex.titles || []).find(function (title) {
        return String(title.number) === citation.titleNumber;
      });
      if (!titleRecord) throw new Error("The eCFR title index did not contain Title " + citation.titleNumber + ".");
      if (titleRecord.reserved) throw new Error("CFR Title " + citation.titleNumber + " is reserved and has no current content.");
      asOfDate = titleRecord.up_to_date_as_of || (titleIndex.meta && titleIndex.meta.date);
      if (!asOfDate) throw new Error("The eCFR did not provide a content date for this title.");
    }

    var ancestry = await requestAncestry(
      asOfDate,
      citation.titleNumber,
      citation.partNumber,
      citation.sectionNumber
    );
    var partNode = findAncestor(ancestry, "part", citation.partNumber);
    if (!partNode) {
      throw new Error("Part " + citation.partNumber + " was not found in Title " + citation.titleNumber + " on " + asOfDate + ".");
    }
    var sectionNode = citation.sectionNumber
      ? findAncestor(ancestry, "section", citation.sectionNumber)
      : null;
    if (citation.sectionNumber && !sectionNode) {
      throw new Error("Section " + citation.sectionNumber + " was not found in Part " + citation.partNumber + " of Title " + citation.titleNumber + " on " + asOfDate + ".");
    }

    var partName = simplifyPartHeading(nodeLabel(partNode)) || ("Part " + citation.partNumber);
    var sectionName = citation.sectionNumber
      ? simplifySectionHeading(nodeLabel(sectionNode), citation.sectionNumber)
      : "";

    return {
      titleNumber: citation.titleNumber,
      partNumber: citation.partNumber,
      sectionNumber: citation.sectionNumber,
      partName: partName,
      sectionName: sectionName,
      asOfDate: asOfDate,
      canonicalURL: citation.canonicalURL,
    };
  }

  function formatPreview(record) {
    var citation = record.sectionNumber
      ? record.titleNumber + " C.F.R. § " + record.sectionNumber
      : record.titleNumber + " C.F.R. Part " + record.partNumber;
    return "Create this Zotero Statute item?\n\n" +
      citation + "\n" + record.partName +
      (record.sectionName ? "\nSection: " + record.sectionName : "") +
      "\neCFR content date: " + record.asOfDate +
      "\n\n" + record.canonicalURL;
  }

  function createZoteroItem(record) {
    var item = new Zotero.Item("statute");
    item.libraryID = Zotero.Libraries.userLibraryID;
    item.setField("nameOfAct", record.partName);
    item.setField("code", "Code of Federal Regulations");
    item.setField("codeNumber", record.titleNumber);
    item.setField("section", record.sectionNumber || ("Part " + record.partNumber));
    item.setField("date", record.asOfDate.slice(0, 4));
    item.setField("url", record.canonicalURL);
    item.setField("accessDate", new Date().toISOString().slice(0, 10));
    item.setField(
      "extra",
      "Type: regulation" +
        "\neCFR content date: " + record.asOfDate +
        "\nPart: " + record.partNumber + " — " + record.partName +
        (record.sectionName ? "\nSection heading: " + record.sectionName : "")
    );
    item.addTag("MetaFetch:eCFR");
    return item;
  }

  return {
    parsePageURL: parsePageURL,
    fetchRecord: fetchRecord,
    formatPreview: formatPreview,
    createZoteroItem: createZoteroItem,
  };
})();
