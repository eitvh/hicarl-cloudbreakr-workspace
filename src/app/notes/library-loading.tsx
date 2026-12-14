export function LibraryLoading(){
  return <div className="nb-loading" role="status">
    <svg aria-hidden="true" viewBox="0 0 112 108" width="112" height="108">
      <defs>
        <linearGradient id="nb-cover" x2=".7" y2="1">
          <stop stopColor="#ffe5a1"/>
          <stop offset="1" stopColor="#ffad29"/>
        </linearGradient>
      </defs>
      <g transform="rotate(-10 56 54)">
        <rect x="26" y="16" width="60" height="76" rx="7" fill="#ad5e12"/>
        <rect x="29" y="76" width="55" height="13" rx="5" fill="#fff4d6"/>
        <path d="M34 86h49" stroke="#eac58e"/>
        <path d="M63 81h10v18l-5-4-5 4z" fill="#d95833"/>
        <rect x="26" y="12" width="60" height="71" rx="7" fill="url(#nb-cover)"/>
        <path d="M36 12v71" stroke="#a9590b" strokeOpacity=".36" strokeWidth="2"/>
        <path d="M46 32h25M46 39h16" stroke="#894912" strokeWidth="3" strokeLinecap="round"/>
      </g>
      <path fill="var(--nb-gold)" d="M94 14q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10M12 62q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7"/>
    </svg>
    Opening personal library…
    <span aria-hidden="true"/>
  </div>;
}
