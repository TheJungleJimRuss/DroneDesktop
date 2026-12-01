import { useState } from 'preact/hooks';
import { Sheet } from '../field/Sheet';
import field from '../field/Field.module.css';
import { errorText } from './format';

/** A confirm that names what goes. Nothing happens until the pilot taps the confirm button. */
export function ConfirmSheet({
  title,
  lines,
  confirm,
  keep = 'Keep it',
  onConfirm,
  onClose,
}: {
  title: string;
  lines: string[];
  confirm: string;
  keep?: string;
  onConfirm(): Promise<unknown>;
  onClose(): void;
}) {
  const [problem, setProblem] = useState('');
  const run = () => {
    setProblem('');
    onConfirm().then(onClose, (error: unknown) => setProblem(errorText(error)));
  };
  return (
    <Sheet title={title} onClose={onClose}>
      {lines.map((line) => (
        <p key={line} class={field.sheetLine}>
          {line}
        </p>
      ))}
      <p class={field.problem} role="alert">
        {problem}
      </p>
      <div class={field.actions}>
        <button type="button" class={field.stopButton} onClick={run}>
          {confirm}
        </button>
        <button type="button" class={field.secondary} onClick={onClose}>
          {keep}
        </button>
      </div>
    </Sheet>
  );
}
