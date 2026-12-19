'use client';

import { AREA_TYPE_LABELS, type AdminArea } from '@/contracts';
import { MapPinned, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { DeleteButton } from '@/components/form/delete-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { adminAreaRows } from '../areas';
import { useAdminAreas, useDeleteArea, useUpdateArea } from '../hooks';

import { ActiveSwitch } from './active-switch';
import { AreaForm } from './area-form';

const INDENT = ['', 'ml-5', 'ml-10'] as const;

/** "এলাকা": municipality and unions with their wards, villages and markets below them. */
export function AreasPanel() {
  const areas = useAdminAreas();
  const [adding, setAdding] = useState(false);

  if (areas.isPending) {
    return (
      <ul aria-busy className="flex w-full flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
        ))}
        <li className="sr-only">এলাকা আনা হচ্ছে…</li>
      </ul>
    );
  }
  if (!areas.data) {
    return (
      <ErrorState
        message={toApiError(areas.error).message}
        onRetry={() => void areas.refetch()}
        retrying={areas.isRefetching}
      />
    );
  }
  return (
    <div className="flex w-full flex-col gap-4">
      <Button className="h-11 w-fit px-5" onClick={() => setAdding(true)}>
        <Plus aria-hidden />
        নতুন এলাকা
      </Button>
      <FormDialog open={adding} onOpenChange={setAdding} title="নতুন এলাকা">
        <AreaForm areas={areas.data} onClose={() => setAdding(false)} />
      </FormDialog>
      {areas.data.length === 0 ? (
        <EmptyState icon={MapPinned} title="এখনো কোনো এলাকা নেই" />
      ) : (
        <ul className="flex flex-col gap-2">
          {adminAreaRows(areas.data).map(({ area, depth }) => (
            <li key={area.id} className={INDENT[Math.min(depth, INDENT.length - 1)]}>
              <AreaRow area={area} areas={areas.data} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AreaRow({ area, areas }: { area: AdminArea; areas: readonly AdminArea[] }) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateArea();
  const remove = useDeleteArea();
  const hasAreasInside = areas.some((other) => other.parentId === area.id && other.isActive);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card shadow-soft px-4 py-2">
      <div className={cn('flex min-w-40 flex-1 flex-col', !area.isActive && 'opacity-60')}>
        <h2 className="font-medium break-words">{area.nameBn}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary">{AREA_TYPE_LABELS[area.type]}</Badge>
          {area.nameEn}
        </p>
      </div>
      <ActiveSwitch
        name={area.nameBn}
        isActive={area.isActive}
        offNote={`বন্ধ করলে খোঁজা, বুকিং আর অর্ডারের তালিকায় এই এলাকা দেখাবে না।${
          hasAreasInside ? ' ভেতরের এলাকাগুলো চালু থাকবে, দরকার হলে সেগুলো আলাদা করে বন্ধ করুন।' : ''
        }`}
        onSave={(isActive) => update.mutateAsync({ id: area.id, body: { isActive } })}
      >
        <Button
          variant="outline"
          className="h-11 px-3"
          aria-label={`${area.nameBn} বদলান`}
          onClick={() => setEditing(true)}
        >
          <Pencil aria-hidden />
          <span className="max-sm:sr-only">বদলান</span>
        </Button>
        <DeleteButton
          name={area.nameBn}
          note="এলাকাটা একেবারে মুছে যাবে। ভেতরে অন্য এলাকা, কোনো মিস্ত্রী, বুকিং বা অর্ডার থাকলে মোছা যায় না, শুধু বন্ধ রাখা যায়।"
          onDelete={() => remove.mutateAsync(area.id)}
        />
      </ActiveSwitch>
      <FormDialog
        open={editing}
        onOpenChange={setEditing}
        title="এলাকার নাম বদলান"
        description={area.nameBn}
      >
        <AreaForm area={area} areas={areas} onClose={() => setEditing(false)} />
      </FormDialog>
    </div>
  );
}
