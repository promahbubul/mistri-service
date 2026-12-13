'use client';

import { useState } from 'react';

import { Chip } from '@/features/bookings/components/chip';

import { AreasPanel } from './areas-panel';
import { SkillsPanel } from './skills-panel';

/** The admin's "বিভাগ ও এলাকা". */
export function CatalogView() {
  const [tab, setTab] = useState<'skills' | 'areas'>('skills');
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="কী দেখবেন" className="flex gap-2">
        <Chip selected={tab === 'skills'} onClick={() => setTab('skills')}>
          কাজের বিভাগ
        </Chip>
        <Chip selected={tab === 'areas'} onClick={() => setTab('areas')}>
          এলাকা
        </Chip>
      </div>
      {tab === 'skills' ? <SkillsPanel /> : <AreasPanel />}
    </div>
  );
}
