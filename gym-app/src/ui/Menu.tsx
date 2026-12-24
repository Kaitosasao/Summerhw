import { Ellipsis } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { IconButton } from './Button';
import { List, Row } from './List';
import { Sheet } from './Sheet';

export interface MenuItem {
  label: string;
  detail?: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/** A "more" button that opens a list of actions. Falsy items are skipped. */
export function Menu({
  label,
  title,
  items,
  icon,
}: {
  /** What VoiceOver reads for the button, e.g. "Options for bench press". */
  label: string;
  title: string;
  items: (MenuItem | false | null | undefined)[];
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label={label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {icon ?? <Ellipsis size={22} aria-hidden />}
      </IconButton>
      <MenuSheet open={open} onClose={() => setOpen(false)} title={title} items={items} />
    </>
  );
}

/** The same list of actions, opened by something else. */
export function MenuSheet({
  open,
  onClose,
  title,
  items,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  items: (MenuItem | false | null | undefined)[];
  children?: ReactNode;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {children}
      <List>
        {items
          .filter((i): i is MenuItem => Boolean(i))
          .map((item) => (
            <Row
              key={item.label}
              title={item.label}
              detail={item.detail}
              icon={item.icon}
              danger={item.danger}
              disabled={item.disabled}
              onClick={() => {
                onClose();
                item.onSelect();
              }}
            />
          ))}
      </List>
    </Sheet>
  );
}
