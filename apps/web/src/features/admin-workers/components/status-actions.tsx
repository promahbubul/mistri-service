'use client';

import { workerReasonBodySchema, type AdminWorker } from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toApiError } from '@/lib/api-error';

import { ACTION_TEXT, adminActions, needsReason, type AdminWorkerAction } from '../actions';
import { useChangeWorkerStatus } from '../hooks';

const REASON_MAX_LENGTH = 255;

const isPositive = (action: AdminWorkerAction) => action === 'APPROVE' || action === 'REINSTATE';

/** The moves allowed from the worker's status. Each takes a second step that says what happens. */
export function StatusActions({ worker }: { worker: AdminWorker }) {
  const [action, setAction] = useState<AdminWorkerAction | null>(null);
  const actions = adminActions(worker.status);

  if (actions.length === 0) {
    return <p className="text-sm text-muted-foreground">এই অবস্থা আর বদলানো যায় না।</p>;
  }
  // An action picked before a refetch may no longer be allowed.
  const open = action !== null && actions.includes(action);
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((name) => (
        <Button
          key={name}
          variant={isPositive(name) ? 'default' : 'destructive'}
          size="lg"
          className="h-11 px-5"
          onClick={() => setAction(name)}
        >
          {ACTION_TEXT[name].button}
        </Button>
      ))}
      <WorkerActionDialog
        worker={worker}
        action={open ? action : null}
        onClose={() => setAction(null)}
      />
    </div>
  );
}

/** The second step of one action, also opened from the row menu of the worker list. */
export function WorkerActionDialog({
  worker,
  action,
  onClose,
}: {
  worker: AdminWorker;
  action: AdminWorkerAction | null;
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={action !== null}
      onOpenChange={(next) => !next && onClose()}
      title={action ? ACTION_TEXT[action].button : ''}
      description={worker.name ?? undefined}
    >
      {action ? (
        <ActionForm key={action} workerId={worker.id} action={action} onClose={onClose} />
      ) : null}
    </FormDialog>
  );
}

function ActionForm({
  workerId,
  action,
  onClose,
}: {
  workerId: string;
  action: AdminWorkerAction;
  onClose: () => void;
}) {
  const change = useChangeWorkerStatus();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const text = ACTION_TEXT[action];
  const withReason = needsReason(action);
  const reasonId = `worker-${action.toLowerCase()}-reason`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    let body: { reason?: string } = {};
    if (withReason) {
      const parsed = workerReasonBodySchema.safeParse({ reason });
      if (!parsed.success) {
        setReasonError(parsed.error.issues[0]?.message);
        return;
      }
      body = parsed.data;
    }
    setFormError(null);
    change.mutate(
      { id: workerId, action, ...body },
      {
        onSuccess: () => {
          toast.success(text.done);
          onClose();
        },
        onError: (error) => {
          const apiError = toApiError(error);
          if (apiError.code === 'CONFLICT') {
            toast.error(apiError.message);
            onClose();
          } else {
            setFormError(apiError.message);
          }
        },
      },
    );
  };

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      {withReason ? (
        <FormField
          id={reasonId}
          label={`${text.button}: কারণ লিখুন`}
          error={reasonError}
          hint={text.explain}
        >
          <Textarea
            id={reasonId}
            autoFocus
            rows={2}
            maxLength={REASON_MAX_LENGTH}
            value={reason}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={describedBy(reasonId, reasonError, 'hint')}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(undefined);
            }}
          />
        </FormField>
      ) : (
        <p>{text.explain}</p>
      )}
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={isPositive(action) ? 'default' : 'destructive'}
          size="lg"
          className="h-11 px-5"
          disabled={change.isPending}
        >
          {change.isPending ? 'জমা হচ্ছে…' : text.confirm}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 px-5"
          disabled={change.isPending}
          onClick={onClose}
        >
          ফিরে যান
        </Button>
      </div>
    </form>
  );
}
