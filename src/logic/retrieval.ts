import '@logseq/libs';
import { BlockEntity, PageEntity } from '@logseq/libs/dist/LSPlugin.user';
import { ExportConfig, Source, EnrichedBlock } from '../types';

export async function collectSources(rootPageName: string, config: ExportConfig): Promise<{ sources: Source[], logs: string[] }> {
    const sources: Source[] = [];
    const logs: string[] = [];
    const log = (msg: string, data?: any) => {
        const ts = new Date().toISOString().split('T')[1].slice(0, -1);
        const str = `[${ts}] ${msg} ${data ? JSON.stringify(data, null, 2) : ''}`;
        console.log(str);
        logs.push(str);
    };

    log(`Starting collection for concept: "${rootPageName}"`);
    log(`Config:`, config);

    // 1. Get Root Page
    const rootPage = await logseq.Editor.getPage(rootPageName);
    if (!rootPage) {
        log(`Root page "${rootPageName}" not found.`);
        return { sources: [], logs };
    }
    log(`Root Page found: ${rootPage.name} (UUID: ${rootPage.uuid})`);

    // Add Root Page as Tier 1 Source
    const rootSource: Source = {
        id: 'S1',
        type: 'page',
        title: rootPage.originalName || rootPage.name,
        score: 100, // Highest priority
        tier: 1,
        blocks: [],
        isAbstract: false
    };

    // Fetch blocks for root page
    // Use UUID for reliability, fallback to name
    const rootBlocks = await logseq.Editor.getPageBlocksTree(rootPage.uuid || rootPage.name);
    log(`Root blocks fetched: ${rootBlocks?.length || 0}`);
    if (rootBlocks && rootBlocks.length > 0) {
        log(`Sample root block:`, rootBlocks[0]);
    }

    // Filter out blocks with no content (container blocks)
    rootSource.blocks = flattenBlocks(rootBlocks)
        .filter(b => b.content && b.content.trim().length > 0)
        .map((b, i) => ({
            ...b,
            dossierId: `S1:B${i + 1}`,
            relevance: 'Root Page Content',
            tier: 1
        } as EnrichedBlock));
    sources.push(rootSource);

    // 2. Connectivity Traversal
    if (config.depth >= 1) {
        const currentGraph = await logseq.App.getCurrentGraph();
        const graphName = currentGraph?.name || 'unknown_graph';

        // Tier 1: Backlinks
        const start = Date.now();

        // getPageLinkedReferences returns Array<[PageEntity, BlockEntity[]]>
        // Each item is a tuple: [SourcePage, ArrayOfBlocksInThatPage]
        // Using UUID is safer than name
        const backlinks = await logseq.Editor.getPageLinkedReferences(rootPage.uuid || rootPage.name);
        log(`Backlinks fetched: ${backlinks?.length || 0} items`);

        if (backlinks) {
            const backlinkSources = new Map<string, Source>();
            for (const item of backlinks) {
                // item is [PageEntity, BlockEntity[]]
                log(`Processing backlink item...`);

                let sourcePage: PageEntity | null = null;
                let blocks: BlockEntity[] = [];

                if (Array.isArray(item)) {
                    // Check format
                    if (item.length >= 2 && Array.isArray(item[1])) {
                        sourcePage = item[0] as PageEntity;
                        blocks = item[1] as BlockEntity[];
                        log(`  -> Page: ${sourcePage?.name}, RefBlocks: ${blocks.length}`);
                    } else {
                        // Weird format?
                        log(`  -> Warn: Unknown format`, item);
                        continue;
                    }
                } else {
                    log(`  -> Warn: Item not array`, item);
                    continue;
                }

                if (!sourcePage) continue;
                const sourcePageName = sourcePage.originalName || sourcePage.name;
                if (!sourcePageName) continue;

                // Get or Create Source
                if (!backlinkSources.has(sourcePageName)) {
                    // Determine type and apply journal filters before fetching blocks.
                    const journalDate = parseJournalDate(sourcePageName);
                    const isJournalPage = journalDate !== null;

                    if (isJournalPage) {
                        if (!config.includeJournals) {
                            log(`  -> Skipping journal (journals disabled): ${sourcePageName}`);
                            continue;
                        }
                        const cutoff = new Date();
                        cutoff.setDate(cutoff.getDate() - config.journalWindow);
                        if (journalDate < cutoff) {
                            log(`  -> Skipping journal (outside window): ${sourcePageName}`);
                            continue;
                        }
                    }

                    const fetchId = sourcePage.uuid || sourcePageName;
                    log(`  -> Fetching full content for ${sourcePageName} (ID: ${fetchId})`);
                    const pageBlocks = await logseq.Editor.getPageBlocksTree(fetchId);

                    if (!pageBlocks) {
                        log(`  -> Warn: Failed to fetch blocks for ${sourcePageName}`);
                        continue;
                    }

                    const flattenedBlocks = flattenBlocks(pageBlocks)
                        .filter(b => b.content && b.content.trim().length > 0);

                    log(`  -> Fetched ${pageBlocks.length} root, ${flattenedBlocks.length} flattened+filtered blocks`);

                    // IDs are placeholder strings until we reassign after sorting.
                    backlinkSources.set(sourcePageName, {
                        id: `_tmp_${backlinkSources.size}`,
                        type: isJournalPage ? 'journal' : 'page',
                        title: sourcePageName,
                        date: isJournalPage ? sourcePageName : undefined,
                        score: 5,
                        tier: 1,
                        blocks: [],
                        isAbstract: false,
                        logseqUrl: `logseq://graph/${graphName}?page=${encodeURIComponent(sourcePageName)}`
                    });

                    const source = backlinkSources.get(sourcePageName)!;

                    source.blocks = flattenedBlocks.map((b, i) => ({
                        ...b,
                        dossierId: `${source.id}:B${i + 1}`,
                        relevance: 'Full Page Content',
                        tier: 1,
                        tokens: 0,
                        charLen: b.content?.length || 0
                    } as any as EnrichedBlock));
                }
            }
            sources.push(...backlinkSources.values());
            log(`Added ${backlinkSources.size} backlink sources to main list`);
        }
    }

    const finalSources = rankSources(sources);

    // Assign stable sequential IDs after sorting so Source Index and section
    // headers always match (S1, S2, S3 … in ranked order).
    finalSources.forEach((s, i) => {
        const id = `S${i + 1}`;
        s.blocks.forEach((b, j) => { b.dossierId = `${id}:B${j + 1}`; });
        s.id = id;
    });

    log(`Collection complete. Total sources: ${finalSources.length}`);
    return { sources: finalSources, logs };
}

function parseJournalDate(name: string): Date | null {
    if (/^\d{4}-\d{2}-\d{2}$/.test(name)) {
        const d = new Date(name);
        return isNaN(d.getTime()) ? null : d;
    }
    const m = name.match(/^([A-Z][a-z]{2}) (\d{1,2})(?:st|nd|rd|th)?, (\d{4})$/);
    if (m) {
        const d = new Date(`${m[1]} ${m[2]}, ${m[3]}`);
        return isNaN(d.getTime()) ? null : d;
    }
    return null;
}

function flattenBlocks(blocks: BlockEntity[] | null | undefined): BlockEntity[] {
    if (!blocks) return [];
    let result: BlockEntity[] = [];
    for (const b of blocks) {
        result.push(b);
        if (b.children && Array.isArray(b.children) && b.children.length > 0) {
            // Handling nested blocks
            // Check if children[0] is an object (BlockEntity) or string (UUID)
            // Typically getPageBlocksTree returns fully expanded objects
            if (typeof b.children[0] !== 'string') {
                result = result.concat(flattenBlocks(b.children as BlockEntity[]));
            }
        }
    }
    return result;
}

export function rankSources(sources: Source[]): Source[] {
    // Sort by Tier (asc), then Score (desc), then Date (desc), then Title (asc)
    return sources.sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier; // Tier 1 < Tier 2
        if (a.score !== b.score) return b.score - a.score; // Score 5 > Score 4
        // Logic for Date and Title...
        return 0;
    });
}

// ... trimSources and estimateTokens ...
export function trimSources(sources: Source[], budget: number, config: ExportConfig): Source[] {
    let currentTokens = 0;
    const result: Source[] = [];

    for (const source of sources) {
        const estimated = estimateTokens(source);
        if (currentTokens + estimated <= budget) {
            result.push(source);
            currentTokens += estimated;
        } else {
            if (config.mode !== 'abstract-only') {
                // Try abstract
                source.isAbstract = true;
                // In real logic, we'd generate the abstract content here or earlier
                source.abstractContent = generateAbstract(source);
                const abstractTokens = 100;
                if (currentTokens + abstractTokens <= budget) {
                    result.push(source);
                    currentTokens += abstractTokens;
                }
            }
        }
    }
    return result;
}

function estimateTokens(source: Source): number {
    let txt = '';
    source.blocks.forEach(b => txt += (b.content || ''));
    return Math.ceil(txt.length / 4);
}

function generateAbstract(source: Source): string {
    return `Abstract for ${source.title}\n- Contains ${source.blocks.length} blocks\n- ... heuristic summary ...`;
}
