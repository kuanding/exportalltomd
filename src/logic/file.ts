
// Call this immediately on button click (while the user gesture is still active)
// to open the save dialog before any async rendering work begins.
export async function promptPdfSaveHandle(concept: string): Promise<FileSystemFileHandle | null> {
    const filename = `${new Date().toISOString().slice(0, 10)}__${concept.replace(/\s+/g, '_')}__dossier.pdf`;
    if (!('showSaveFilePicker' in window)) return null;
    try {
        return await (window as any).showSaveFilePicker({
            suggestedName: filename,
            types: [{ description: 'PDF Document', accept: { 'application/pdf': ['.pdf'] } }],
        });
    } catch (err) {
        // User cancelled
        throw err;
    }
}

// Write the rendered blob to the handle obtained from promptPdfSaveHandle,
// or fall back to a blob-download if the File System Access API is unavailable.
export async function writePdf(pdfBlob: Blob, handle: FileSystemFileHandle | null, concept: string): Promise<void> {
    if (handle) {
        const writable = await (handle as any).createWritable();
        await writable.write(pdfBlob);
        await writable.close();
    } else {
        const filename = `${new Date().toISOString().slice(0, 10)}__${concept.replace(/\s+/g, '_')}__dossier.pdf`;
        const url = URL.createObjectURL(pdfBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}

export async function saveDossier(content: string, manifest: string, concept: string) {
    const filename = `${new Date().toISOString().slice(0, 10)}__${concept.replace(/\s+/g, '_')}__dossier.md`;
    const manifestName = filename.replace('.md', '_manifest.json');

    // In Logseq plugin API, writing to disk outside the graph is tricky.
    // The spec says: /exports/llm-dossiers/
    // We can try to use the File System Access API if the browser supports it (Logseq usually allows this).

    if ('showSaveFilePicker' in window) {
        try {
            // @ts-ignore
            const handle = await window.showSaveFilePicker({
                suggestedName: filename,
                types: [{
                    description: 'Markdown Dossier',
                    accept: { 'text/markdown': ['.md'] }
                }]
            });
            // @ts-ignore
            const writable = await handle.createWritable();
            await writable.write(content);
            await writable.close();

            // How to save manifest next to it? 
            // Without a directory handle, we can't easily save the second file automatically 
            // without prompting again, which is annoying.
            // Maybe we just log it or prompt again?
            // Or we just save the dossier for now.

        } catch (err) {
            console.error('File save cancelled or failed', err);
        }
    } else {
        // Fallback: download blob
        downloadString(content, filename);
        downloadString(manifest, manifestName);
    }
}

function downloadString(text: string, filename: string) {
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
