'use client';

import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { toApiError } from '@/lib/api-error';

/**
 * Switching on happens at once; switching off says first what it means and asks. The row's other
 * buttons are the children: they make room for the question.
 */
export function ActiveSwitch({
  name,
  isActive,
  offNote,
  onSave,
  children,
}: {
  name: string;
  isActive: boolean;
  offNote: string;
  onSave: (isActive: boolean) => Promise<unknown>;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (next: boolean) => {
    setSaving(true);
    try {
      await onSave(next);
      setAsking(false);
    } catch (error) {
      toast.error(toApiError(error).message);
    } finally {
      setSaving(false);
    }
  };

  const confirm = (
    <div className="flex flex-col gap-4">
      <p>{offNote}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          className="h-11 px-4"
          disabled={saving}
          onClick={() => void save(false)}
        >
          {saving ? 'বন্ধ হচ্ছে…' : 'হ্যাঁ, বন্ধ করুন'}
        </Button>
        <Button
          variant="outline"
          className="h-11 px-4"
          autoFocus
          disabled={saving}
          onClick={() => setAsking(false)}
        >
          থাক
        </Button>
      </div>
    </div>
  );
  return (
    <>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
        <Switch
          checked={isActive}
          disabled={saving}
          aria-label={`${name} চালু`}
          onCheckedChange={(next) => (next ? void save(true) : setAsking(true))}
        />
        {isActive ? 'চালু' : 'বন্ধ'}
      </label>
      {children}
      <FormDialog
        open={asking}
        onOpenChange={(next) => !next && !saving && setAsking(false)}
        title={`${name} বন্ধ করবেন?`}
      >
        {confirm}
      </FormDialog>
    </>
  );
}
