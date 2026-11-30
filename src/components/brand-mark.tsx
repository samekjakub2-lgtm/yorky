/** Logo Yorky – neutrálne „Y“ v značkovom prechode (bez symbolov, ktoré by niekoho prezradili). */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`bg-brand flex size-14 items-center justify-center rounded-2xl ${className}`}>
      <svg viewBox="0 0 24 24" className="size-3/5" fill="none">
        <path
          d="M5 4l7 9 7-9M12 13v8"
          stroke="#fff"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
