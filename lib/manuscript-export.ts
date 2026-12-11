"use client";

import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { strToU8, zipSync } from "fflate";

export type ManuscriptChapter = { title: string; content: string; position: number };
export type ManuscriptDetails = { title: string; author: string; chapters: ManuscriptChapter[] };

function cleanName(value: string) {
  return value.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "-").slice(0, 80) || "manuscript";
}
function paragraphsFrom(chapters: ManuscriptChapter[]) {
  return chapters.flatMap((chapter) => [
    { text: chapter.title, heading: true },
    ...chapter.content.split(/\r?\n/).map((text) => ({ text, heading: false })),
  ]);
}
export async function makeManuscriptFile(format: "pdf" | "docx" | "epub", details: ManuscriptDetails) {
  const ordered = [...details.chapters].sort((a,b) => a.position-b.position);
  if (!ordered.length || !ordered.some((chapter) => chapter.content.trim())) {
    throw new Error("Add at least one chapter with writing before exporting.");
  }
  const fileName = cleanName(details.title);
  if (format === "docx") {
    const children = [
      new Paragraph({ text: details.title, heading: HeadingLevel.TITLE, spacing: { after: 220 } }),
      new Paragraph({ children: [new TextRun({ text: details.author || "Author", italics: true })], spacing: { after: 900 } }),
      ...ordered.flatMap((chapter) => [
        new Paragraph({ text: chapter.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: true, spacing: { before: 240, after: 180 } }),
        ...chapter.content.split(/\r?\n/).map((line) => new Paragraph({ text: line || " ", spacing: { after: 150, line: 360 } })),
      ]),
    ];
    const doc = new Document({ sections: [{ properties: {}, children }] });
    return { blob: await Packer.toBlob(doc), fileName: fileName + ".docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  }

  if (format === "pdf") {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRoman);
    const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
    const margin = 65;
    const width = 612, height = 792, fontSize = 11, lineHeight = 17;
    let page = pdf.addPage([width, height]), y = height - margin;
    const addPage = () => { page = pdf.addPage([width, height]); y = height - margin; };
    const drawWrapped = (text: string, useBold = false, size = fontSize, gap = 0) => {
      const activeFont = useBold ? bold : font;
      const maxWidth = width - margin * 2;
      const words = text.split(/\s+/);
      let line = "";
      for (const word of words) {
        const candidate = line ? line + " " + word : word;
        if (activeFont.widthOfTextAtSize(candidate, size) > maxWidth && line) {
          if (y < margin + lineHeight) addPage();
          page.drawText(line, { x: margin, y, size, font: activeFont, color: rgb(0.16,0.14,0.20) });
          y -= lineHeight; line = word;
        } else line = candidate;
      }
      if (line) {
        if (y < margin + lineHeight) addPage();
        page.drawText(line, { x: margin, y, size, font: activeFont, color: rgb(0.16,0.14,0.20) });
        y -= lineHeight;
      }
      y -= gap;
    };
    drawWrapped(details.title, true, 24, 12);
    drawWrapped(details.author || "Author", false, 12, 44);
    for (const chapter of ordered) {
      addPage();
      drawWrapped(chapter.title, true, 17, 16);
      for (const line of chapter.content.split(/\r?\n/)) {
        if (line.trim()) drawWrapped(line, false, fontSize, 5);
        else y -= 9;
      }
    }
    const bytes = await pdf.save();
    return { blob: new Blob([bytes as BlobPart], { type: "application/pdf" }), fileName: fileName + ".pdf", mime: "application/pdf" };
  }

  const escapeHtml = (value: string) => value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const chapterFiles = ordered.map((chapter, index) => {
    const id = "chapter-" + (index + 1);
    const body = chapter.content.split(/\r?\n/).map((line) => line.trim() ? "<p>" + escapeHtml(line) + "</p>" : "").join("\n");
    return { id, title: chapter.title, path: "OEBPS/" + id + ".xhtml", html: '<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en"><head><title>' + escapeHtml(chapter.title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body><h1>' + escapeHtml(chapter.title) + "</h1>" + body + "</body></html>" };
  });
  const nav = chapterFiles.map((chapter) => '<li><a href="' + chapter.id + '.xhtml">' + escapeHtml(chapter.title) + "</a></li>").join("");
  const manifest = chapterFiles.map((chapter) => '<item id="' + chapter.id + '" href="' + chapter.id + '.xhtml" media-type="application/xhtml+xml"/>').join("");
  const spine = chapterFiles.map((chapter) => '<itemref idref="' + chapter.id + '"/>').join("");
  const opf = '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" prefix="dcterms: http://purl.org/dc/terms/" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:uuid:' + crypto.randomUUID() + '</dc:identifier><dc:title>' + escapeHtml(details.title) + '</dc:title><dc:creator>' + escapeHtml(details.author || "Author") + '</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d{3}Z$/, "Z") + '</meta></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="css" href="style.css" media-type="text/css"/>' + manifest + '</manifest><spine>' + spine + '</spine></package>';
  const navHtml = '<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><h1>Contents</h1><ol>' + nav + '</ol></nav></body></html>';
  const files: Record<string, Uint8Array> = {
    "mimetype": [strToU8("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    "OEBPS/content.opf": strToU8(opf),
    "OEBPS/nav.xhtml": strToU8(navHtml),
    "OEBPS/style.css": strToU8("body{font-family:serif;line-height:1.6;margin:5%;}h1{page-break-before:always;}p{margin:0 0 1em;}"),
  };
  chapterFiles.forEach((chapter) => { files[chapter.path] = strToU8(chapter.html); });
  const zipped = zipSync(files, { level: 6 });
  return { blob: new Blob([zipped as BlobPart], { type: "application/epub+zip" }), fileName: fileName + ".epub", mime: "application/epub+zip" };
}

