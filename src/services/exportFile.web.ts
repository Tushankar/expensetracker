import type { ShareResult } from './exportFile';

export type { ShareResult } from './exportFile';

/**
 * The web build's export: the same contract as `exportFile.ts`, without a file
 * system.
 *
 * On an iPhone (Safari or the installed home-screen app) the file goes to the
 * system share sheet via the Web Share API, where Save to Files, Mail and Drive
 * all live. That is the closest match to the native app. Browsers that cannot
 * share files (most desktops), or a share the browser refuses because the tap
 * that started it was too long ago, get an ordinary download instead.
 */
export async function shareTextFile(input: {
  filename: string;
  content: string;
  mimeType: string;
  dialogTitle: string;
}): Promise<ShareResult> {
  const blob = new Blob([input.content], { type: input.mimeType });
  const file = new File([blob], input.filename, { type: input.mimeType });

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: input.dialogTitle });
      return { status: 'shared' };
    } catch (error) {
      // Closing the share sheet is a decision, not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return { status: 'shared' };
      // NotAllowedError and anything else: fall through to a download.
    }
  }

  download(blob, input.filename);
  return { status: 'saved', uri: input.filename };
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked late: Safari reads the URL asynchronously after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
