import '@logseq/libs';
import React, { useState, useEffect } from 'react';
import { collectSources, trimSources } from '../logic/retrieval';
import { generateDossier, generateManifest } from '../logic/format';
import { saveDossier, promptPdfSaveHandle, writePdf } from '../logic/file';
import { buildImageMap } from '../logic/images';
import { exportToPdf } from '../logic/pdf';
import { ExportConfig } from '../types';

export const ExportDialog = () => {
    const [visible, setVisible] = useState(false);
    const [concept, setConcept] = useState('');
    const [depth, setDepth] = useState(1);
    const [includeJournals, setIncludeJournals] = useState(true);
    const [journalWindow, setJournalWindow] = useState(36500);
    const [budget, setBudget] = useState(20000);
    const [mode, setMode] = useState<'excerpts' | 'full' | 'abstract-only'>('excerpts');
    const [exportFormat, setExportFormat] = useState<'md' | 'pdf'>('md');
    const [processing, setProcessing] = useState(false);
    const [progress, setProgress] = useState('');

    useEffect(() => {
        const handler = (e: any) => {
            setVisible(true);
            setConcept(e?.detail?.page || 'Current Page');
        };
        document.addEventListener('concept-bundle:show', handler);
        return () => { document.removeEventListener('concept-bundle:show', handler); };
    }, []);

    const handleExport = async () => {
        if (!concept) return;

        setProcessing(true);
        setProgress('Collecting sources...');

        try {
            const config: ExportConfig = {
                concept,
                depth: depth as 0 | 1 | 2,
                includeJournals,
                journalWindow,
                budget,
                mode,
                exportFormat,
            };

            const { sources: rawSources, logs } = await collectSources(concept, config);

            setProgress(`Ranking and trimming (${rawSources.length} sources)...`);
            const finalSources = trimSources(rawSources, budget, config);

            const meta = {
                generatedAt: new Date().toISOString(),
                vaultName: 'Current Vault',
                pluginVersion: '0.0.1',
                config,
                logs,
            };

            if (exportFormat === 'pdf') {
                // Prompt for save location immediately — showSaveFilePicker requires
                // a live user-gesture context which expires after a few seconds.
                setProgress('Choose where to save the PDF...');
                const handle = await promptPdfSaveHandle(concept);

                setProgress('Resolving images...');
                const graph = await logseq.App.getCurrentGraph();
                const graphPath = graph?.path || '';
                const imageMap = await buildImageMap(finalSources, graphPath);

                setProgress('Rendering PDF...');
                const pdfBlob = exportToPdf(finalSources, meta, imageMap);

                setProgress('Saving PDF...');
                await writePdf(pdfBlob, handle, concept);
            } else {
                setProgress('Generating Markdown...');
                const content = generateDossier(finalSources, meta);
                const manifest = generateManifest(finalSources, meta);

                setProgress('Saving file...');
                await saveDossier(content, manifest, concept);
            }

            setProgress('Done!');
            setTimeout(() => {
                setProcessing(false);
                close();
            }, 1500);

        } catch (e) {
            console.error(e);
            setProgress('Error: ' + (e as Error).message);
            setProcessing(false);
        }
    };

    const close = () => {
        logseq.hideMainUI();
        setVisible(false);
    };

    return (
        <div
            className="cbe-overlay"
            style={{ display: visible ? 'flex' : 'none' }}
            onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        >
            <div className="cbe-modal">
                <h2 className="cbe-title">Export Concept Bundle</h2>

                <div className="cbe-field-group">
                    <label className="cbe-label">Root Concept</label>
                    <input
                        type="text"
                        value={concept}
                        readOnly
                        className="cbe-input"
                        disabled
                    />
                </div>

                <div className="cbe-row cbe-field-group">
                    <div className="cbe-col">
                        <label className="cbe-label">Graph Depth</label>
                        <select
                            value={depth}
                            onChange={(e) => setDepth(Number(e.target.value))}
                            className="cbe-select"
                        >
                            <option value={0}>0 (Only Page)</option>
                            <option value={1}>1 (Direct Links)</option>
                            <option value={2}>2 (Extended)</option>
                        </select>
                    </div>
                    <div className="cbe-col">
                        <label className="cbe-label">Budget (Tokens)</label>
                        <input
                            type="number"
                            value={budget}
                            onChange={(e) => setBudget(Number(e.target.value))}
                            className="cbe-input"
                        />
                    </div>
                </div>

                <div className="cbe-field-group cbe-checkbox-wrapper">
                    <input
                        type="checkbox"
                        checked={includeJournals}
                        onChange={(e) => setIncludeJournals(e.target.checked)}
                        id="include-journals"
                    />
                    <label htmlFor="include-journals" className="cbe-label" style={{ marginBottom: 0 }}>Include Journals</label>
                    {includeJournals && (
                        <div className="mt-2 ml-6">
                            <select
                                value={journalWindow}
                                onChange={(e) => setJournalWindow(Number(e.target.value))}
                                className="cbe-select text-sm"
                            >
                                <option value={36500}>All Time</option>
                                <option value={3650}>Last 10 Years</option>
                                <option value={1825}>Last 5 Years</option>
                                <option value={1095}>Last 3 Years</option>
                                <option value={365}>Last 1 Year</option>
                                <option value={30}>Last Month</option>
                                <option value={7}>Within Last Week</option>
                            </select>
                        </div>
                    )}
                </div>

                <div className="cbe-field-group">
                    <label className="cbe-label">Export Mode</label>
                    <div className="cbe-mode-buttons">
                        {(['excerpts', 'full', 'abstract-only'] as const).map(m => (
                            <button
                                key={m}
                                onClick={() => setMode(m)}
                                className={`cbe-btn-mode ${mode === m ? 'active' : ''}`}
                            >
                                {m.charAt(0).toUpperCase() + m.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="cbe-field-group">
                    <label className="cbe-label">Format</label>
                    <div className="cbe-mode-buttons">
                        {(['md', 'pdf'] as const).map(f => (
                            <button
                                key={f}
                                onClick={() => setExportFormat(f)}
                                className={`cbe-btn-mode ${exportFormat === f ? 'active' : ''}`}
                            >
                                {f === 'md' ? 'Markdown' : 'PDF'}
                            </button>
                        ))}
                    </div>
                    {exportFormat === 'pdf' && (
                        <p className="cbe-hint">PDF includes embedded images. Large dossiers may take 10–20 seconds to render.</p>
                    )}
                </div>

                {processing && (
                    <div className="cbe-status">
                        <p>{progress}</p>
                    </div>
                )}

                <div className="cbe-actions">
                    <button onClick={close} className="cbe-btn cbe-btn-secondary">Cancel</button>
                    <button
                        onClick={handleExport}
                        disabled={processing}
                        className="cbe-btn cbe-btn-primary"
                    >
                        Export
                    </button>
                </div>
            </div>
        </div>
    );
};
