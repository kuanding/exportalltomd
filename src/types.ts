import { BlockEntity, PageEntity } from '@logseq/libs/dist/LSPlugin.user';

export interface ExportConfig {
    concept: string;
    depth: 0 | 1 | 2;
    includeJournals: boolean;
    journalWindow: number; // days
    budget: number; // tokens
    mode: 'excerpts' | 'full' | 'abstract-only';
    exportFormat: 'md' | 'pdf';
}

export type SourceType = 'page' | 'journal' | 'block';

export interface Source {
    id: string; // S1, S2...
    type: SourceType;
    title: string;
    originalTitle?: string; // For journals like "Jan 1st, 2024"
    date?: string; // YYYY-MM-DD
    path?: string; // pages/foo.md
    logseqUrl?: string; // logseq://...
    score: number;
    tier: 1 | 2 | 3;
    blocks: EnrichedBlock[];
    isAbstract: boolean;
    abstractContent?: string;
}

export interface EnrichedBlock extends BlockEntity {
    dossierId: string; // S1:B1
    relevance?: string; // "direct mention"
    tokens?: number;
    charLen?: number;
}

export interface Meta {
    generatedAt: string;
    pluginVersion: string;
    vaultName: string;
    config: ExportConfig;
    logs?: string[];
}
