import {
  Map,
  FolderOpen,
  Database,
  Code2,
  AlertTriangle,
  Terminal,
  GitBranch,
  BookOpen,
} from 'lucide-react';
import { FileIcon } from '../primitives/file-icon';

const STATUS_DOT: Record<string, string> = {
  draft: 'bg-[var(--color-text-tertiary)]',
  approved: 'bg-[var(--color-interactive)]',
  executing: 'bg-[var(--color-info-text)] animate-pulse',
  'awaiting-review': 'bg-[var(--color-warning-text)]',
  complete: 'bg-[var(--color-success-text)]',
  reviewed: 'bg-[var(--color-success-text)] opacity-50',
};

export function MentionIcon({ type, label, statusBadge }: { type: string; label: string; statusBadge?: string }) {
  const iconClass = 'size-4 shrink-0';
  switch (type) {
    case 'plan':
      return (
        <span className="relative shrink-0 flex items-center justify-center">
          <Map className={`${iconClass} text-[var(--color-text-secondary)]`} />
          {statusBadge && (
            <span className={`absolute -top-0.5 -right-0.5 size-1.5 rounded-full ${STATUS_DOT[statusBadge]}`} />
          )}
        </span>
      );
    case 'file':
      return <FileIcon filename={label} size={16} />;
    case 'folder':
      return <FolderOpen className={`${iconClass} text-[var(--color-warning-text)]`} />;
    case 'database':
      return <Database className={`${iconClass} text-[var(--color-interactive)]`} />;
    case 'symbol':
      return <Code2 className={`${iconClass} text-[var(--color-info-text)]`} />;
    case 'problem':
      return <AlertTriangle className={`${iconClass} text-[var(--color-warning-text)]`} />;
    case 'terminal':
      return <Terminal className={`${iconClass} text-[var(--color-text-secondary)]`} />;
    case 'git':
      return <GitBranch className={`${iconClass} text-[var(--color-danger-text)]`} />;
    case 'doc':
      return <BookOpen className={`${iconClass} text-[var(--color-text-secondary)]`} />;
  }
}
