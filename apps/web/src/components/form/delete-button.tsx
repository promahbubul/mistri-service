'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { toApiError } from '@/lib/api-error';

/** "মুছুন", then a question: a deleted row cannot come back. The api refuses one in use. */
export function DeleteButton({
  name,
  note,
  onDelete,
}: {
  name: string;
  note: string;
  onDelete: () => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const remove = async () => {
    setDeleting(true);
    setProblem(null);
    try {
      await onDelete();
      setAsking(false);
      toast.success(`${name} মোছা হয়েছে`);
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-10 text-muted-foreground hover:text-destructive"
        aria-label={`${name} মুছুন`}
        title="মুছুন"
        onClick={() => {
          setProblem(null);
          setAsking(true);
        }}
      >
        <Trash2 aria-hidden />
      </Button>
      <FormDialog
        open={asking}
        onOpenChange={(next) => !next && !deleting && setAsking(false)}
        title={`${name} মুছবেন?`}
      >
        <div className="flex flex-col gap-4">
          <p>{note}</p>
          <FormError message={problem} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              className="h-11 px-4"
              disabled={deleting}
              onClick={() => void remove()}
            >
              {deleting ? 'মোছা হচ্ছে…' : 'হ্যাঁ, মুছুন'}
            </Button>
            <Button
              variant="outline"
              className="h-11 px-4"
              autoFocus
              disabled={deleting}
              onClick={() => setAsking(false)}
            >
              থাক
            </Button>
          </div>
        </div>
      </FormDialog>
    </>
  );
}
