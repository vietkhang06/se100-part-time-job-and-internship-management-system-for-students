import Image from 'next/image';

export function Brand({ labelClassName }: { labelClassName?: string }) {
  return (
    <>
      <Image src="/icon.svg" width={32} height={32} alt="" unoptimized className="shrink-0" />
      <span className={labelClassName}>CampusJob</span>
    </>
  );
}