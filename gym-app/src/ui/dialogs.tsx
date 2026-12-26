import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from './Button';
import { TextArea } from './fields';
import { Sheet } from './Sheet';
import styles from './dialogs.module.css';

/**
 * Questions that can be asked from anywhere:
 *   if (await confirm({ title: 'Delete this workout?', action: 'Delete', danger: true })) ...
 */

interface Shared {
  title: string;
  body?: ReactNode;
  /** The button says what will happen: "Delete workout", not "OK". */
  action: string;
  cancel?: string;
  danger?: boolean;
}
export type ConfirmOptions = Shared;
export interface ReasonOptions extends Shared {
  /** Label above the text box. */
  label: string;
  placeholder?: string;
  /** Allow an empty answer. */
  optional?: boolean;
}

type Question =
  | { kind: 'confirm'; id: number; options: ConfirmOptions; answer: (yes: boolean) => void }
  | { kind: 'reason'; id: number; options: ReasonOptions; answer: (text: string | null) => void };

let queue: Question[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const change = (next: Question[]) => {
  queue = next;
  listeners.forEach((l) => l());
};

/** Resolves to true if the user goes ahead. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    change([...queue, { kind: 'confirm', id: nextId++, options, answer: resolve }]);
  });
}

/** Asks for a short text. Resolves to null if the user backs out. */
export function askReason(options: ReasonOptions): Promise<string | null> {
  return new Promise((resolve) => {
    change([...queue, { kind: 'reason', id: nextId++, options, answer: resolve }]);
  });
}

/** Rendered once, at the top of the app. */
export function DialogHost() {
  const questions = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => queue,
  );
  const question = questions[0];
  if (!question) return null;
  const done = () => change(queue.filter((q) => q.id !== question.id));

  if (question.kind === 'reason') {
    return (
      <ReasonSheet
        key={question.id}
        options={question.options}
        onAnswer={(text) => {
          done();
          question.answer(text);
        }}
      />
    );
  }
  const { options, answer } = question;
  const reply = (yes: boolean) => {
    done();
    answer(yes);
  };
  return (
    <Sheet
      key={question.id}
      open
      onClose={() => reply(false)}
      title={options.title}
      footer={
        <>
          <Button variant={options.danger ? 'dangerFill' : 'primary'} size="l" full onClick={() => reply(true)}>
            {options.action}
          </Button>
          <Button size="l" full onClick={() => reply(false)}>
            {options.cancel ?? 'Cancel'}
          </Button>
        </>
      }
    >
      {options.body && <div className={styles.body}>{options.body}</div>}
    </Sheet>
  );
}

function ReasonSheet({
  options,
  onAnswer,
}: {
  options: ReasonOptions;
  onAnswer: (text: string | null) => void;
}) {
  const [text, setText] = useState('');
  const trimmed = text.trim();
  return (
    <Sheet
      open
      onClose={() => onAnswer(null)}
      title={options.title}
      dismissible={trimmed === ''}
      footer={
        <>
          <Button
            variant={options.danger ? 'dangerFill' : 'primary'}
            size="l"
            full
            disabled={!options.optional && trimmed === ''}
            onClick={() => onAnswer(trimmed)}
          >
            {options.action}
          </Button>
          <Button size="l" full onClick={() => onAnswer(null)}>
            {options.cancel ?? 'Cancel'}
          </Button>
        </>
      }
    >
      {options.body && <div className={styles.body}>{options.body}</div>}
      <TextArea label={options.label} value={text} onChange={setText} placeholder={options.placeholder} rows={2} />
    </Sheet>
  );
}
