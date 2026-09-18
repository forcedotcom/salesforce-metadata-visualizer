import { useState, useRef, useCallback, useEffect } from 'react';
import { getIconClass } from '../primitives/file-icon';

export interface FileAttachment {
  id: string;
  file: File;
  /**
   * Filesystem path when the attachment originated from a path source
   * (drag-and-drop URI list, pasted file path) rather than a real OS
   * file blob. Consumers should read this first and fall back to
   * `file.text()` / `file` blob bytes only when `path` is absent — for
   * path-sourced attachments the `file` is a zero-byte placeholder
   * carrying just the filename and a sentinel `application/octet-stream`
   * MIME type.
   */
  path?: string;
}

export interface AttachmentCandidate {
  file: File;
  /** Filesystem path for path-backed candidates such as IDE explorer drops. */
  path?: string;
}

export interface AttachmentAdmissionFeedback {
  /** Host-owned, plain-language explanation for the rejected candidates. */
  message: string;
  /** Visual tone only; ChatComposer determines polite vs assertive announcement from whether anything was accepted. */
  variant?: 'warning' | 'danger';
}

export interface AttachmentAdmissionResult {
  /** Original candidate objects to admit, in any order. The hook restores source order before insertion. */
  accepted: readonly AttachmentCandidate[];
  /** Optional rejected subset. When omitted, the hook derives it from candidates not present in `accepted`. */
  rejected?: readonly AttachmentCandidate[];
  /** Host-owned explanation for any rejection (limits and product policy stay outside vibes-ui). */
  feedback?: AttachmentAdmissionFeedback;
}

export type AdmitAttachments = (
  candidates: readonly AttachmentCandidate[],
  currentAttachments: readonly FileAttachment[]
) => AttachmentAdmissionResult;

export interface ImagePreviewState {
  visible: boolean;
  url: string | null;
  top: number;
  left: number;
  name: string;
}

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']);

function isImageFile(file: File): boolean {
  return IMAGE_TYPES.has(file.type);
}

function isImageFilename(filename: string): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext);
}

export function isFilePath(text: string): boolean {
  if (!text.trim()) return false;
  const trimmed = text.trim();
  if (trimmed.includes('://')) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('~/') || trimmed.startsWith('./')) return true;
  if (/\.\w{1,10}$/.test(trimmed) && !trimmed.includes(' ') && trimmed.includes('/')) return true;
  return false;
}

const ZWS = '​';

function uriToPath(uri: string): string | null {
  if (uri.startsWith('file://')) {
    try {
      const pathname = decodeURIComponent(new URL(uri).pathname);
      // On Windows, `new URL('file:///C:/...').pathname` returns
      // `/C:/...` — strip the leading slash so downstream consumers
      // see a native Windows path.
      if (/^\/[A-Za-z]:/.test(pathname)) return pathname.slice(1);
      return pathname;
    } catch (err) {
      console.debug('[useFileAttachments] failed to parse file URI:', uri, err);
      return null;
    }
  }
  if (uri.startsWith('/') || uri.startsWith('~/') || uri.startsWith('./')) return uri;
  return null;
}

export interface UseFileAttachmentsOptions {
  editableRef: React.RefObject<HTMLDivElement | null>;
  onAttachmentsChange?: (attachments: FileAttachment[]) => void;
  /**
   * Optional synchronous, policy-neutral admission gate. Called once per picker,
   * paste, or drop gesture before attachment state or composer tokens mutate.
   * Product limits, MIME rules, and copy belong to the host.
   */
  admitAttachments?: AdmitAttachments;
  /** Receives the normalized result for every non-empty attachment gesture. */
  onAttachmentAdmission?: (result: AttachmentAdmissionResult) => void;
}

export interface UseFileAttachmentsReturn {
  attachments: FileAttachment[];
  isDragOver: boolean;
  imagePreview: ImagePreviewState;
  addFiles: (files: FileList | File[]) => void;
  addFilePath: (path: string) => void;
  removeAttachment: (id: string) => void;
  clearAttachments: () => void;
  handleFilePaste: (e: React.ClipboardEvent) => boolean;
  handleFileBackspace: (e: React.KeyboardEvent) => boolean;
  handleDragEnter: (e: React.DragEvent) => void;
  handleDragLeave: (e: React.DragEvent) => void;
  handleDragOver: (e: React.DragEvent) => void;
  handleDrop: (e: React.DragEvent) => void;
  handleFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function buildFileToken(id: string, filename: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'mention-token';
  span.contentEditable = 'false';
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', `file: ${filename}`);
  span.dataset.mentionId = id;
  span.dataset.mentionType = 'file';
  span.dataset.mentionLabel = filename;

  const wrap = document.createElement('span');
  wrap.className = 'mention-token-icon-wrap';
  const iconClass = getIconClass(filename);
  const icon = document.createElement('span');
  icon.className = `seti-icon seti-icon-${iconClass} mention-token-icon`;
  icon.setAttribute('aria-hidden', 'true');
  wrap.appendChild(icon);

  const xSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  xSvg.setAttribute('viewBox', '0 0 24 24');
  xSvg.setAttribute('fill', 'none');
  xSvg.setAttribute('stroke', 'currentColor');
  xSvg.setAttribute('stroke-width', '2');
  xSvg.setAttribute('stroke-linecap', 'round');
  xSvg.setAttribute('stroke-linejoin', 'round');
  xSvg.className.baseVal = 'mention-token-x';
  for (const d of ['M18 6L6 18', 'M6 6l12 12']) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    xSvg.appendChild(path);
  }
  wrap.appendChild(xSvg);

  span.appendChild(wrap);
  const label = document.createElement('span');
  label.className = 'mention-token-label';
  label.textContent = filename;
  span.appendChild(label);
  return span;
}

export function useFileAttachments({
  editableRef,
  onAttachmentsChange,
  admitAttachments,
  onAttachmentAdmission,
}: UseFileAttachmentsOptions): UseFileAttachmentsReturn {
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const attachmentsRef = useRef<FileAttachment[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [imagePreview, setImagePreview] = useState<ImagePreviewState>({
    visible: false,
    url: null,
    top: 0,
    left: 0,
    name: '',
  });
  const dragCounterRef = useRef(0);
  const previewShowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewUrlsRef = useRef<Map<string, string>>(new Map());

  const insertTokenAtCursor = useCallback(
    (id: string, filename: string) => {
      const el = editableRef.current;
      if (!el) return;
      el.focus();

      const selection = window.getSelection();
      let range: Range;

      if (selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)) {
        range = selection.getRangeAt(0);
      } else {
        range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
      }

      const token = buildFileToken(id, filename);
      const spacer = document.createElement('span');
      spacer.textContent = ZWS;
      spacer.style.lineHeight = '22px';

      try {
        range.deleteContents();
        range.insertNode(spacer);
        range.insertNode(token);
      } catch (err) {
        if (!(err instanceof DOMException)) throw err;
        console.debug('[useFileAttachments] range insert failed, appending:', err.message);
        el.appendChild(token);
        el.appendChild(spacer);
      }

      try {
        const newRange = document.createRange();
        newRange.setStart(spacer, 1);
        newRange.collapse(true);
        selection?.removeAllRanges();
        selection?.addRange(newRange);
      } catch (err) {
        if (!(err instanceof DOMException)) throw err;
        console.debug('[useFileAttachments] cursor reposition failed:', err.message);
      }
    },
    [editableRef]
  );

  const addCandidates = useCallback(
    (candidates: readonly AttachmentCandidate[]) => {
      if (candidates.length === 0) return;

      // Keep private source/current snapshots so a host that mutates the arrays at
      // runtime cannot reorder candidates or corrupt the hook's live attachment state.
      const sourceCandidates = [...candidates];
      const policyCandidates = [...sourceCandidates];
      const currentAttachments = [...attachmentsRef.current];
      const decision = admitAttachments?.(policyCandidates, currentAttachments) ?? {
        accepted: sourceCandidates,
      };
      const requestedAccepted = new Set(decision.accepted);
      // The host chooses a subset; source order remains owned by the user's gesture.
      // Ignoring foreign/cloned objects also prevents a policy callback from injecting
      // candidates that were not part of this picker/paste/drop operation.
      const accepted = sourceCandidates.filter((candidate) => requestedAccepted.has(candidate));
      const acceptedSet = new Set(accepted);
      // Normalize from the actual accepted subset so overlapping, foreign, or
      // incomplete host `rejected` arrays cannot make feedback counts lie.
      const rejected = sourceCandidates.filter((candidate) => !acceptedSet.has(candidate));
      const result: AttachmentAdmissionResult = { ...decision, accepted, rejected };
      onAttachmentAdmission?.(result);
      if (accepted.length === 0) return;

      const newAttachments: FileAttachment[] = accepted.map(({ file, path }) => ({
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        ...(path === undefined ? {} : { path }),
      }));
      const next = [...attachmentsRef.current, ...newAttachments];
      attachmentsRef.current = next;
      setAttachments(next);
      onAttachmentsChange?.(next);
      for (const attachment of newAttachments) {
        insertTokenAtCursor(attachment.id, attachment.file.name);
      }
    },
    [admitAttachments, insertTokenAtCursor, onAttachmentAdmission, onAttachmentsChange]
  );

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      addCandidates(Array.from(files, (file) => ({ file })));
    },
    [addCandidates]
  );

  const addFilePaths = useCallback(
    (paths: readonly string[]) => {
      const candidates = paths.map((path) => {
        const filename = path.split('/').pop() ?? path;
        return { path, file: new File([], filename, { type: 'application/octet-stream' }) };
      });
      addCandidates(candidates);
    },
    [addCandidates]
  );

  const addFilePath = useCallback(
    (path: string) => {
      addFilePaths([path]);
    },
    [addFilePaths]
  );

  const removeAttachment = useCallback(
    (id: string) => {
      const previewUrl = previewUrlsRef.current.get(id);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrlsRef.current.delete(id);
        setImagePreview((p) =>
          p.url === previewUrl ? { visible: false, url: null, top: 0, left: 0, name: '' } : p
        );
      }
      if (previewShowTimer.current) {
        clearTimeout(previewShowTimer.current);
        previewShowTimer.current = null;
      }
      const next = attachmentsRef.current.filter((item) => item.id !== id);
      attachmentsRef.current = next;
      setAttachments(next);
      onAttachmentsChange?.(next);
      const el = editableRef.current;
      if (!el) return;
      const token = el.querySelector(`.mention-token[data-mention-id="${CSS.escape(id)}"]`);
      if (token) {
        const spacer = token.nextSibling;
        if (spacer && (spacer as HTMLElement).textContent === ZWS) {
          spacer.parentNode?.removeChild(spacer);
        }
        token.parentNode?.removeChild(token);
      }
    },
    [editableRef, onAttachmentsChange]
  );

  const clearAttachments = useCallback(() => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    if (previewShowTimer.current) {
      clearTimeout(previewShowTimer.current);
      previewShowTimer.current = null;
    }
    if (previewHideTimer.current) {
      clearTimeout(previewHideTimer.current);
      previewHideTimer.current = null;
    }
    setImagePreview({ visible: false, url: null, top: 0, left: 0, name: '' });
    attachmentsRef.current = [];
    setAttachments([]);
    onAttachmentsChange?.([]);
  }, [onAttachmentsChange]);

  const handleFilePaste = useCallback(
    (e: React.ClipboardEvent): boolean => {
      try {
        const items = e.clipboardData.items;
        const pastedFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) pastedFiles.push(file);
          }
        }
        if (pastedFiles.length > 0) {
          e.preventDefault();
          addFiles(pastedFiles);
          return true;
        }

        const text = e.clipboardData.getData('text/plain');
        if (text && isFilePath(text)) {
          e.preventDefault();
          addFilePath(text.trim());
          return true;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'SecurityError') {
          console.debug('[useFileAttachments] clipboard access denied:', err.message);
          return false;
        }
        throw err;
      }

      return false;
    },
    [addFiles, addFilePath]
  );

  const handleFileBackspace = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (e.key !== 'Backspace') return false;
      const selection = window.getSelection();
      if (!selection || !selection.isCollapsed || !selection.anchorNode) return false;

      const node = selection.anchorNode;
      const offset = selection.anchorOffset;

      if (node.nodeType === Node.TEXT_NODE && offset === 0) {
        const prev = node.previousSibling as HTMLElement | null;
        if (prev?.classList?.contains('mention-token') && prev.dataset.mentionId) {
          const id = prev.dataset.mentionId;
          if (attachments.some((a) => a.id === id)) {
            e.preventDefault();
            removeAttachment(id);
            return true;
          }
        }
      } else if (node.nodeType === Node.ELEMENT_NODE && offset > 0) {
        const children = (node as HTMLElement).childNodes;
        const prev = children[offset - 1] as HTMLElement | null;
        if (prev?.classList?.contains('mention-token') && prev.dataset.mentionId) {
          const id = prev.dataset.mentionId;
          if (attachments.some((a) => a.id === id)) {
            e.preventDefault();
            removeAttachment(id);
            return true;
          }
        }
      }

      return false;
    },
    [removeAttachment, attachments]
  );

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (dragCounterRef.current === 1) setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) setIsDragOver(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      dragCounterRef.current = 0;
      setIsDragOver(false);
      if (e.dataTransfer.files.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        addFiles(e.dataTransfer.files);
        return;
      }
      // VS Code's file explorer (and most IDE tree views) populate `text/uri-list` only — `dataTransfer.files` stays empty because the drag source is a tree node, not an OS file. Fall back to URI list parsing so explorer drops produce the same attachment chips as OS drops.
      const uriList = e.dataTransfer.getData('text/uri-list');
      if (!uriList) return;
      // The user dropped *something* on the composer — their intent is "attach", never "navigate". Prevent the browser's default drop handling before we know whether any URI resolves to a usable path; otherwise unrecognized schemes (vscode-remote://, ssh://) fall through to navigation in webview/iframe contexts.
      e.preventDefault();
      e.stopPropagation();
      const paths = uriList
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'))
        .map(uriToPath)
        .filter((p): p is string => p !== null);
      addFilePaths(paths);
    },
    [addFiles, addFilePaths]
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        addFiles(e.target.files);
      }
      e.target.value = '';
    },
    [addFiles]
  );

  useEffect(() => {
    const el = editableRef.current;
    if (!el) return;

    const imageAttachments = attachments.filter(
      (a) => a.file.size > 0 && (isImageFile(a.file) || isImageFilename(a.file.name))
    );
    if (imageAttachments.length === 0) return;

    const imageMap = new Map(imageAttachments.map((a) => [a.id, a]));

    const onMouseOver = (e: MouseEvent) => {
      const token = (e.target as HTMLElement).closest?.('.mention-token') as HTMLElement | null;
      if (!token) return;
      const id = token.dataset.mentionId;
      if (!id) return;
      const att = imageMap.get(id);
      if (!att) return;

      if (previewHideTimer.current) {
        clearTimeout(previewHideTimer.current);
        previewHideTimer.current = null;
      }
      previewShowTimer.current = setTimeout(() => {
        const rect = token.getBoundingClientRect();
        const top = rect.top - 4;
        let left = rect.left;
        const overflow = left + 320 - window.innerWidth + 8;
        if (overflow > 0) left = Math.max(8, left - overflow);
        let url = previewUrlsRef.current.get(att.id);
        if (!url) {
          try {
            url = URL.createObjectURL(att.file);
            previewUrlsRef.current.set(att.id, url);
          } catch (err) {
            if (!(err instanceof DOMException)) throw err;
            console.debug('[useFileAttachments] createObjectURL failed:', err.message);
            return;
          }
        }
        setImagePreview({ visible: true, url, top, left, name: att.file.name });
      }, 250);
    };

    const onMouseOut = (e: MouseEvent) => {
      const token = (e.target as HTMLElement).closest?.('.mention-token') as HTMLElement | null;
      const related = (e.relatedTarget as HTMLElement | null)?.closest?.('.mention-token');
      if (token && token === related) return;
      if (previewShowTimer.current) {
        clearTimeout(previewShowTimer.current);
        previewShowTimer.current = null;
      }
      previewHideTimer.current = setTimeout(
        () => setImagePreview((p) => ({ ...p, visible: false })),
        150
      );
    };

    el.addEventListener('mouseover', onMouseOver);
    el.addEventListener('mouseout', onMouseOut);

    return () => {
      el.removeEventListener('mouseover', onMouseOver);
      el.removeEventListener('mouseout', onMouseOut);
      if (previewShowTimer.current) {
        clearTimeout(previewShowTimer.current);
        previewShowTimer.current = null;
      }
      if (previewHideTimer.current) {
        clearTimeout(previewHideTimer.current);
        previewHideTimer.current = null;
      }
    };
  }, [attachments, editableRef]);

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => {
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.clear();
    };
  }, []);

  return {
    attachments,
    isDragOver,
    imagePreview,
    addFiles,
    addFilePath,
    removeAttachment,
    clearAttachments,
    handleFilePaste,
    handleFileBackspace,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFileInputChange,
  };
}
