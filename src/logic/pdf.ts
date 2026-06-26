import { jsPDF } from 'jspdf';
import { Source, Meta } from '../types';

const PAGE_W = 210;   // A4 mm
const PAGE_H = 297;
const MARGIN = 14;
const CONTENT_W = PAGE_W - MARGIN * 2;
const PT_TO_MM = 0.352778;

// Strip Markdown syntax to plain text for PDF rendering.
function toPlainText(content: string): string {
    return content
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')          // strip images (handled separately)
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')          // links → label
        .replace(/\*\*([^*]+)\*\*/g, '$1')                // bold
        .replace(/\*([^*]+)\*/g, '$1')                    // italic
        .replace(/`([^`]+)`/g, '$1')                      // inline code
        .replace(/^#+\s+/gm, '')                          // headings
        .replace(/^[-*]\s+/gm, '• ')                     // bullets
        .trim();
}

// Extract image refs from a block: returns [{alt, src}]
function extractImages(content: string): Array<{ alt: string; src: string }> {
    const results: Array<{ alt: string; src: string }> = [];
    for (const m of content.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)) {
        results.push({ alt: m[1], src: m[2] });
    }
    return results;
}

interface Ctx {
    doc: jsPDF;
    y: number;
}

function newPage(ctx: Ctx) {
    ctx.doc.addPage();
    ctx.y = MARGIN;
}

function ensureSpace(ctx: Ctx, needed: number) {
    if (ctx.y + needed > PAGE_H - MARGIN) newPage(ctx);
}

function addLine(ctx: Ctx, text: string, opts: {
    size?: number;
    bold?: boolean;
    color?: string;
    indent?: number;
    lineGap?: number;
} = {}) {
    const { size = 10, bold = false, color = '#1a1a1a', indent = 0, lineGap = 1.5 } = opts;
    ctx.doc.setFontSize(size);
    ctx.doc.setFont('helvetica', bold ? 'bold' : 'normal');
    ctx.doc.setTextColor(color);

    const maxW = CONTENT_W - indent;
    const lines = ctx.doc.splitTextToSize(text, maxW) as string[];
    const lineH = size * PT_TO_MM * 1.4;

    ensureSpace(ctx, lineH);
    ctx.doc.text(lines, MARGIN + indent, ctx.y);
    ctx.y += lines.length * lineH + lineGap;
}

function addRule(ctx: Ctx) {
    ensureSpace(ctx, 4);
    ctx.doc.setDrawColor('#cccccc');
    ctx.doc.setLineWidth(0.2);
    ctx.doc.line(MARGIN, ctx.y, MARGIN + CONTENT_W, ctx.y);
    ctx.y += 3;
}

function addImage(ctx: Ctx, dataUrl: string, alt: string) {
    try {
        const props = ctx.doc.getImageProperties(dataUrl);
        const maxW = CONTENT_W;
        const scale = Math.min(1, (maxW / props.width) * (1 / 3.7795));  // px → mm
        const w = props.width * scale * 3.7795;
        const h = props.height * scale * 3.7795;

        ensureSpace(ctx, h + 3);
        ctx.doc.addImage(dataUrl, MARGIN, ctx.y, w, h);
        ctx.y += h + 3;
        if (alt) {
            addLine(ctx, `↑ ${alt}`, { size: 7, color: '#888888', lineGap: 3 });
        }
    } catch {
        addLine(ctx, `[Image: ${alt}]`, { size: 9, color: '#888888' });
    }
}

export function exportToPdf(sources: Source[], meta: Meta, imageMap: Map<string, string>): Blob {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const ctx: Ctx = { doc, y: MARGIN };

    // ── Header ──────────────────────────────────────────────────────────
    addLine(ctx, `LLM Dossier — ${meta.config.concept}`, { size: 18, bold: true, lineGap: 2 });
    addLine(ctx, `Generated: ${meta.generatedAt}   Vault: ${meta.vaultName}   Plugin: ${meta.pluginVersion}`,
        { size: 7, color: '#888888', lineGap: 3 });

    addLine(ctx,
        'How to use: Answer questions using only the sources below. Cite as [S#] or [S#:B#]. Say what is missing if uncertain.',
        { size: 9, color: '#444444', lineGap: 2 });

    addLine(ctx,
        `Settings: depth=${meta.config.depth}  journals=${meta.config.includeJournals ? 'on' : 'off'}  mode=${meta.config.mode}  budget=${meta.config.budget}`,
        { size: 8, color: '#666666', lineGap: 4 });

    // ── Source index ─────────────────────────────────────────────────────
    addRule(ctx);
    addLine(ctx, 'Source Index', { size: 13, bold: true, lineGap: 2 });
    for (const s of sources) {
        addLine(ctx,
            `${s.id.padEnd(5)} ${s.type.padEnd(8)} ${s.title}${s.date ? '   ' + s.date : ''}`,
            { size: 8.5, indent: 2 });
    }

    // ── Sources ───────────────────────────────────────────────────────────
    for (const s of sources) {
        newPage(ctx);

        addLine(ctx, `[${s.id}]  ${s.title}`, { size: 14, bold: true, lineGap: 1 });
        addLine(ctx, `${s.type}${s.date ? '   ' + s.date : ''}`,
            { size: 8, color: '#666666', lineGap: 3 });
        addRule(ctx);

        if (s.isAbstract && s.abstractContent) {
            addLine(ctx, 'Abstract', { size: 10, bold: true, lineGap: 1 });
            addLine(ctx, s.abstractContent, { size: 9.5, indent: 3 });
        } else {
            for (const block of s.blocks) {
                if (!block.content?.trim()) continue;

                const text = toPlainText(block.content);
                const images = extractImages(block.content);

                if (text) {
                    ensureSpace(ctx, 6);
                    // Left border marker
                    ctx.doc.setDrawColor('#dddddd');
                    ctx.doc.setLineWidth(0.4);
                    const beforeY = ctx.y;
                    addLine(ctx, text, { size: 9.5, indent: 4, lineGap: 1 });
                    ctx.doc.line(MARGIN + 1, beforeY - 1, MARGIN + 1, ctx.y);
                    ctx.y += 1.5;
                }

                for (const { alt, src } of images) {
                    const dataUrl = imageMap.get(src);
                    if (dataUrl) {
                        addImage(ctx, dataUrl, alt);
                    } else {
                        addLine(ctx, `[Image: ${alt || src}]`, { size: 8, color: '#aaaaaa', indent: 4 });
                    }
                }
            }
        }
    }

    // ── Debug logs ────────────────────────────────────────────────────────
    if (meta.logs?.length) {
        newPage(ctx);
        addLine(ctx, 'Debug Logs', { size: 13, bold: true, lineGap: 2 });
        for (const log of meta.logs) {
            addLine(ctx, log, { size: 7, color: '#555555', lineGap: 0.5 });
        }
    }

    return doc.output('blob');
}
