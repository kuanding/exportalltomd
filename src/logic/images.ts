import { Source } from '../types';

// Regex matching both local asset refs and remote image URLs
const IMAGE_REF_RE = /!\[([^\]]*)\]\(([^)]+)\)/g;

export function extractImageRefs(content: string): string[] {
    const refs: string[] = [];
    let m: RegExpExecArray | null;
    IMAGE_REF_RE.lastIndex = 0;
    while ((m = IMAGE_REF_RE.exec(content)) !== null) {
        refs.push(m[2]);
    }
    return refs;
}

// Build a file:// URL for a relative asset path like ../assets/foo.png
function resolveAssetUrl(relativePath: string, graphPath: string): string {
    const assetFilename = relativePath.replace(/^.*assets\//, '');
    // Normalize Windows backslashes, encode path segments but not separators
    const normalized = graphPath.replace(/\\/g, '/').replace(/\/$/, '');
    const encodedSegments = normalized.split('/').map(seg => encodeURIComponent(seg).replace(/%3A/gi, ':')).join('/');
    return `file:///${encodedSegments}/assets/${encodeURIComponent(assetFilename)}`;
}

// Load an <img> element and draw it to a canvas to get a data URL.
// Works for both file:// (Electron allows img src) and https:// URLs.
function imgElementToDataUrl(src: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || 1;
            canvas.height = img.naturalHeight || 1;
            canvas.getContext('2d')!.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
        img.src = src;
    });
}


async function resolveToDataUrl(ref: string, graphPath: string): Promise<string> {
    // Remote URLs are skipped — only local graph assets are embedded in the PDF.
    if (ref.startsWith('http://') || ref.startsWith('https://')) {
        throw new Error('remote');
    }
    const fileUrl = ref.startsWith('file://') ? ref : resolveAssetUrl(ref, graphPath);
    return imgElementToDataUrl(fileUrl);
}

export async function buildImageMap(sources: Source[], graphPath: string): Promise<Map<string, string>> {
    const allRefs = new Set<string>();
    for (const source of sources) {
        for (const block of source.blocks) {
            if (block.content) {
                for (const ref of extractImageRefs(block.content)) {
                    allRefs.add(ref);
                }
            }
        }
    }

    const map = new Map<string, string>();
    await Promise.all(
        Array.from(allRefs).map(async (ref) => {
            try {
                map.set(ref, await resolveToDataUrl(ref, graphPath));
            } catch (e) {
                console.warn(`[CBE] Could not resolve image: ${ref}`, e);
            }
        })
    );
    return map;
}
