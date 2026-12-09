/** Browser actions for a PDF we already hold as a Blob: print, preview, save and share. */

export function savePdf(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function previewPdf(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

/** Loads the PDF into a hidden frame and opens the browser's print dialog; falls back to a new tab. */
export function printPdf(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.onload = () => {
    try { frame.contentWindow?.focus(); frame.contentWindow?.print(); }
    catch { window.open(url, '_blank', 'noopener'); }  // some browsers will not print a PDF inside a frame
    setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
  };
  frame.src = url;
  document.body.appendChild(frame);
}

/** Share the file with the device's share sheet; where there is none, save it and open WhatsApp with a note. */
export async function sharePdf(blob: Blob, name: string, title = 'Document'): Promise<void> {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    try { await navigator.share({ files: [file], title, text: name }); } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; }
    return;
  }
  savePdf(blob, name);
  window.open('https://wa.me/?text=' + encodeURIComponent(`${title} ${name} has been downloaded. Please attach the PDF to this chat.`), '_blank', 'noopener');
}
