import { toBanglaDigits, type EngineerInfo as EngineerInfoData } from '@/contracts';
import { GraduationCap } from 'lucide-react';

import { consultationFeeText } from '../format';

/** An engineer's degree, membership and fee (decision 0008). The certificate is never public. */
export function EngineerInfo({ engineer }: { engineer: EngineerInfoData }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="flex items-center gap-1.5 font-semibold">
        <GraduationCap className="size-5 text-primary" aria-hidden />
        ইঞ্জিনিয়ারিং যোগ্যতা
      </h2>
      <p className="break-words">
        {engineer.degree}, {engineer.institution} ({toBanglaDigits(engineer.passingYear)})
      </p>
      {engineer.membershipNo ? (
        <p className="text-sm text-muted-foreground">সদস্য নম্বর: {engineer.membershipNo}</p>
      ) : null}
      <p className="text-sm text-muted-foreground">
        পরামর্শ ফি: {consultationFeeText(engineer.consultationFee)}
      </p>
    </section>
  );
}
