/** Promise-based confirmation and text-prompt dialogs, available anywhere via hooks. */
import { AlertDialog } from 'radix-ui';
import { createContext, useCallback, useContext, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from './button';
import { Input } from './form';
import { Dialog } from './overlay';

interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

interface PromptOptions {
  title: string;
  label: string;
  initial?: string;
  confirmLabel?: string;
}

type Request =
  | ({ kind: 'confirm'; resolve: (ok: boolean) => void } & ConfirmOptions)
  | ({ kind: 'prompt'; resolve: (value: string | null) => void } & PromptOptions);

const Context = createContext<{ ask: (request: Request) => void } | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const [value, setValue] = useState('');
  const ask = useCallback((next: Request) => {
    if (next.kind === 'prompt') setValue(next.initial ?? '');
    setRequest(next);
  }, []);

  const finish = (ok: boolean) => {
    if (!request) return;
    if (request.kind === 'confirm') request.resolve(ok);
    else request.resolve(ok && value.trim() ? value.trim() : null);
    setRequest(null);
  };

  return (
    <Context.Provider value={{ ask }}>
      {children}
      <AlertDialog.Root open={request?.kind === 'confirm'} onOpenChange={(open) => !open && finish(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[60] animate-fade-in bg-slate-900/40" />
          <AlertDialog.Content className="fixed inset-x-4 top-1/2 z-[60] mx-auto max-w-sm -translate-y-1/2 animate-fade-in rounded-2xl bg-white p-5 shadow-pop">
            {request?.kind === 'confirm' && (
              <>
                <AlertDialog.Title className="text-base font-semibold text-slate-900">{request.title}</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm text-slate-500">
                  {request.description ?? 'This cannot be undone.'}
                </AlertDialog.Description>
                <div className="mt-5 flex justify-end gap-2">
                  <AlertDialog.Cancel asChild>
                    <Button>Cancel</Button>
                  </AlertDialog.Cancel>
                  <AlertDialog.Action asChild>
                    <Button variant={request.danger ? 'danger' : 'primary'} onClick={() => finish(true)}>
                      {request.confirmLabel ?? 'Confirm'}
                    </Button>
                  </AlertDialog.Action>
                </div>
              </>
            )}
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      <Dialog open={request?.kind === 'prompt'} onOpenChange={(open) => !open && finish(false)} title={request?.kind === 'prompt' ? request.title : ''}>
        {request?.kind === 'prompt' && (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (value.trim()) finish(true);
            }}
            className="space-y-4"
          >
            <label className="block space-y-1.5 text-[13px] font-medium">
              {request.label}
              <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <Button onClick={() => finish(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!value.trim()}>
                {request.confirmLabel ?? 'Save'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </Context.Provider>
  );
}

function useDialogs() {
  const context = useContext(Context);
  if (!context) throw new Error('DialogProvider is missing');
  return context;
}

export function useConfirm() {
  const { ask } = useDialogs();
  return useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => ask({ kind: 'confirm', resolve, ...options })), [ask]);
}

export function usePrompt() {
  const { ask } = useDialogs();
  return useCallback((options: PromptOptions) => new Promise<string | null>((resolve) => ask({ kind: 'prompt', resolve, ...options })), [ask]);
}
