import Image from 'next/image';

export function BrandMark({ size = 32 }: { size?: number }) {
  return <Image src="/campusjob-mark-transparent.png" width={size} height={size} alt="" unoptimized className="shrink-0 object-contain" />;
}

export function Brand({ labelClassName }: { labelClassName?: string }) {
  return (
    <>
      <BrandMark />
      <span className={`text-foreground ${labelClassName ?? ''}`}>Campus<span className="text-primary">Job</span></span>
    </>
  );
}
