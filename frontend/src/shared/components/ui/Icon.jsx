export default function Icon({ name, className = 'h-5 w-5' }) {
  const paths = {
    search: 'M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z',
    cart: 'M3 4h2l2.2 10.2a1 1 0 001 .8h8.6a1 1 0 001-.7L19.5 8H6.2M9 20a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z',
    truck: 'M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm11 0a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
    shield: 'M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3zM9 12l2 2 4-4',
    refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    menu: 'M4 6h16M4 12h16M4 18h16',
    book: 'M12 6.5C9 4 5.5 4 3 5v14c3-1 6-1 9 1.5 3-2.5 6-2.5 9-1.5V5c-2.5-1-6-1-9 1.5Zm0 0v14',
    clipboard: 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8m-8 4h6',
    route: 'M7 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 6h7a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7',
    checklist: 'M13 6h7m-7 6h7m-7 6h7M4 6l1.5 1.5L9 4m-5 8 1.5 1.5L9 10m-5 8 1.5 1.5L9 16',
    dashboard: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 8h16M8 16v-3m4 3v-5m4 5v-4',
    graduation: 'M2 9.5 12 5l10 4.5L12 14 2 9.5ZM6.5 11.5V16c3 2.5 8 2.5 11 0v-4.5M22 9.5V16',
    classroom: 'M4.5 4h15A1.5 1.5 0 0 1 21 5.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-10A1.5 1.5 0 0 1 4.5 4ZM9 17v3m6-3v3m-8 0h10M7 9h4m-2-2v4m5-2h3m-3 3h3',
    students: 'M15 20H3v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2Zm1.5-6a4.5 4.5 0 0 1 4.5 4.5V20M12 7.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3-3a3 3 0 0 1 0 6',
    openDoor: 'M5 20V5h13v15M3 20h8m4 0h6M5 5l10-2v19l-10-2m6-8v1',
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
