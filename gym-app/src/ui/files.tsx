import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { isAppleTouch, isInstalled } from '@/app/device';
import { formatNumber } from '@/domain/units';
import { Button, type ButtonVariant } from './Button';
import { cx } from './cx';
import buttonStyles from './Button.module.css';
import styles from './files.module.css';
import { attempt } from './toast';

/** "820 KB", "3.4 MB" */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1_000_000) return `${formatNumber(bytes / 1000)} KB`;
  return `${formatNumber(bytes / 1_000_000, 1)} MB`;
}

/** On a phone, files go out through the share sheet ("Save to Files"). */
function sharesFiles(file: File): boolean {
  return (
    (isAppleTouch || isInstalled() || navigator.maxTouchPoints > 0) &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

type Outcome = 'saved' | 'cancelled' | 'needsTap';

/**
 * Hand a file to the user. Must be called from a tap. If making the file took
 * so long that the phone no longer counts it as one, the answer is 'needsTap'.
 */
async function handOver(file: File): Promise<Outcome> {
  if (!sharesFiles(file)) {
    download(file);
    return 'saved';
  }
  try {
    // Only the file: with a title or text, iPhone saves an extra text file.
    await navigator.share({ files: [file] });
    return 'saved';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    if (error instanceof DOMException && error.name === 'NotAllowedError') return 'needsTap';
    throw error;
  }
}

/**
 * A button that makes a file and hands it over: share sheet on a phone,
 * download on a computer. When making it takes a while, the button turns into
 * "Save ..." and waits for a second tap, because phones insist on a fresh one.
 */
export function SaveFileButton({
  label,
  make,
  onSaved,
  variant = 'secondary',
  full,
  icon,
  disabled,
}: {
  label: string;
  /** Builds the file. Show a problem by throwing an Error with a readable message. */
  make: () => Promise<File> | File;
  /** Only after it really went out, not when the user cancels. */
  onSaved?: (file: File) => void;
  variant?: ButtonVariant;
  full?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<File | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async () => {
    setBusy(true);
    await attempt('Couldn’t save the file.', async () => {
      const file = ready ?? (await make());
      const outcome = await handOver(file);
      if (outcome === 'saved') onSaved?.(file);
      if (mounted.current) setReady(outcome === 'needsTap' ? file : null);
    });
    if (mounted.current) setBusy(false);
  };

  return (
    <Button
      variant={ready ? 'primary' : variant}
      full={full}
      icon={icon}
      busy={busy}
      disabled={disabled}
      onClick={() => void run()}
    >
      {ready ? `Ready. Tap to save (${formatBytes(ready.size)})` : label}
    </Button>
  );
}

/**
 * A button that opens the phone's file or photo picker. Leave out `accept` for
 * data files: iPhone greys out .json and .csv otherwise. Check the content instead.
 */
export function PickFileButton({
  label,
  onPick,
  accept,
  capture,
  multiple = false,
  variant = 'secondary',
  full,
  icon,
  busy = false,
}: {
  label: string;
  onPick: (files: File[]) => void;
  accept?: string;
  capture?: 'user' | 'environment';
  multiple?: boolean;
  variant?: ButtonVariant;
  full?: boolean;
  icon?: ReactNode;
  busy?: boolean;
}) {
  const id = useId();
  return (
    <span className={cx(styles.pick, full && styles.full)}>
      <input
        id={id}
        type="file"
        className={styles.input}
        accept={accept}
        capture={capture}
        multiple={multiple}
        disabled={busy}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // So picking the same file again counts as a change.
          e.target.value = '';
          if (files.length > 0) onPick(files);
        }}
      />
      <label
        htmlFor={id}
        className={cx(buttonStyles.button, buttonStyles[variant], buttonStyles.m, full && buttonStyles.full)}
        aria-disabled={busy || undefined}
      >
        {icon}
        <span className={buttonStyles.label}>{busy ? 'One moment' : label}</span>
      </label>
    </span>
  );
}
