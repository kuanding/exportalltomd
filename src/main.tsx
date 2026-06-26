import '@logseq/libs';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ExportDialog } from './ui/ExportDialog';
import './styles.css';

async function main() {
    console.log('Logseq Concept Bundle Exporter plugin loaded');

    // Register command to show UI
    logseq.App.registerUIItem('toolbar', {
        key: 'export-dossier',
        template: `
      <a data-on-click="showExportDialog" class="button">
        <i class="ti ti-download"></i>
      </a>
    `,
    });

    // Provide model for the button click
    logseq.provideModel({
        async showExportDialog() {
            const page = await logseq.Editor.getCurrentPage();
            const pageName = page?.originalName || page?.name || 'Current Page';

            logseq.showMainUI();

            // Dispatch event with actual page name
            document.dispatchEvent(new CustomEvent('concept-bundle:show', {
                detail: { page: pageName }
            }));
        },
    });

    // Mount React App
    const root = createRoot(document.getElementById('app')!);
    root.render(<ExportDialog />);
}

logseq.ready(main).catch(console.error);
