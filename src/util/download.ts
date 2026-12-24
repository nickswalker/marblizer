export function downloadBlob(filename: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Some browsers consume the URL asynchronously after the click.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function downloadText(filename: string, text: string, mimeType: string) {
    downloadBlob(filename, new Blob([text], {type: mimeType}));
}
