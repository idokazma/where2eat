export const trafficUrl = 'https://vercel.com/ido-kazmas-projects/where2eat/analytics';

export function TrafficLink() {
  return (
    <a href={trafficUrl} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit rounded-xl border border-current px-4 py-2 font-bold hover:bg-[var(--color-accent-subtle)]">
      פתיחת Vercel Analytics ↗
    </a>
  );
}
