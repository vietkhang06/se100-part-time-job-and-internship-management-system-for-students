import Image from 'next/image';

export function Brand({ labelClassName }: { labelClassName?: string }) {
  return (
    <>
      <Image src="/icon.png" width={32} height={32} alt="" unoptimized className="size-8 shrink-0 object-contain" />
      <span className={`text-foreground ${labelClassName ?? ''}`}>Campus<span className="text-primary">Job</span></span>
    </>
  );
}