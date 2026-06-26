
import { Source, Meta } from '../types';

// Replace image src references with resolved data URLs when available.
function substituteImages(content: string, imageMap: Map<string, string>): string {
    return content.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
        const dataUrl = imageMap.get(src);
        return dataUrl ? `![${alt}](${dataUrl})` : match;
    });
}

export function generateDossier(sources: Source[], meta: Meta, imageMap?: Map<string, string>): string {
    const lines: string[] = [];

    // 6.1 Header
    lines.push(`# LLM Dossier — [[${meta.config.concept}]]`);
    lines.push(``);
    lines.push(`Generated: ${meta.generatedAt}`);
    lines.push(`Vault: ${meta.vaultName}`);
    lines.push(`Plugin: ${meta.pluginVersion}`);
    lines.push(``);
    lines.push(`## How to use this dossier`);
    lines.push(`- Answer questions using only the sources below when possible.`);
    lines.push(`- Cite sources as [S#] or [S#:B#].`);
    lines.push(`- If uncertain or missing info, say what’s missing.`);
    lines.push(``);
    lines.push(`## Export settings`);
    lines.push(`- Root concept: [[${meta.config.concept}]]`);
    lines.push(`- Graph depth: ${meta.config.depth}`);
    lines.push(`- Journals: ${meta.config.includeJournals ? 'on' : 'off'} (window: last ${meta.config.journalWindow} days)`);
    lines.push(`- Mode: ${meta.config.mode}`);
    lines.push(`- Budget: ${meta.config.budget} tokens`);
    lines.push(``);

    // 6.2 Source Index
    lines.push(`## Source Index`);
    lines.push(`| ID | Type | Title | Date | Link |`);
    lines.push(`|---|---|---|---|---|`);
    sources.forEach(s => {
        lines.push(`| ${s.id} | ${s.type} | ${s.title} | ${s.date || ''} | [Open](${s.logseqUrl || ''}) |`);
    });
    lines.push(``);

    // 6.3 Sources Section
    sources.forEach(s => {
        lines.push(`---`);
        lines.push(``);
        lines.push(`## [${s.id}] ${s.title}`);
        lines.push(`Type: ${s.type}`);
        if (s.path) lines.push(`Path: ${s.path}`);
        if (s.date) lines.push(`Date: ${s.date}`);
        lines.push(`Logseq: ${s.logseqUrl || 'N/A'}`);
        lines.push(``);

        if (s.isAbstract && s.abstractContent) {
            lines.push(`### Abstract`);
            lines.push(s.abstractContent);
        } else {
            lines.push(`### Extracts`);
            s.blocks.forEach(b => {
                let cleanContent = b.content || '';
                if (imageMap) {
                    cleanContent = substituteImages(cleanContent, imageMap);
                    // Strip non-image asset links (PDFs, etc.)
                    cleanContent = cleanContent.replace(/\[([^\]]*)\]\((?!data:)[^)]*assets\/[^)]*\)/g, '[File: $1]');
                } else {
                    // MD export: strip all local asset references.
                    // Keep a label only when alt text is non-empty; otherwise remove entirely.
                    cleanContent = cleanContent.replace(/!\[([^\]]*)\]\([^)]*assets\/[^)]*\)/g,
                        (_, alt) => alt.trim() ? `[Asset: ${alt.trim()}]` : '');
                    cleanContent = cleanContent.replace(/\[([^\]]*)\]\([^)]*assets\/[^)]*\)/g,
                        (_, label) => label.trim() ? `[File: ${label.trim()}]` : '');
                    // Drop lines that are now entirely whitespace after stripping.
                    cleanContent = cleanContent.split('\n')
                        .filter(line => line.trim().length > 0)
                        .join('\n');
                }

                lines.push(cleanContent);
                lines.push(``);
                if (b.children && Array.isArray(b.children) && b.children.length > 0) {
                    // In real logic, we'd handle children recursively or output them here?
                    // Requirement says "Context: ... Children: <truncated>"
                    // For now, simple output
                }
            });
        }
        lines.push(``);
        lines.push(`### Notes`);
        // lines.push(`- Relevance: ${s.score} ...`); // Or explicit relevance
        lines.push(``);
    });

    // 6.4 Debug Logs (Requested by user)
    if (meta.logs && meta.logs.length > 0) {
        lines.push(`---`);
        lines.push(``);
        lines.push(`## Debug Logs`);
        lines.push('```');
        meta.logs.forEach(l => lines.push(l));
        lines.push('```');
    }

    return lines.join('\n');
}

export function generateManifest(sources: Source[], meta: Meta): string {
    const manifest = {
        concept: meta.config.concept,
        generated_at: meta.generatedAt,
        plugin_version: meta.pluginVersion,
        settings: meta.config,
        sources_included: sources.map(s => ({
            id: s.id,
            type: s.type,
            title: s.title,
            path: s.path,
            blocks: s.blocks.map(b => ({ id: b.dossierId }))
            // logseqUrl: ...
        }))
    };
    return JSON.stringify(manifest, null, 2);
}
