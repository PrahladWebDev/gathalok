import React from 'react';

const P = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  bold: 'M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z', italic: 'M19 4h-9M14 20H5M15 4 9 20', underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 21h16', strike: 'M16 4H9a3 3 0 0 0-2.800 4M14 12a4 4 0 0 1 0 8H6M4 12h16',
  sub: 'm4 5 8 8M12 5l-8 8M20 19h-4c0-1.500.44-2 1.500-2.500S20 15.330 20 14a2 2 0 0 0-3.600-1.200', sup: 'm4 19 8-8M12 19l-8-8M20 12h-4c0-1.500.44-2 1.500-2.500S20 8.330 20 7a2 2 0 0 0-3.600-1.200',
  color: 'M6 17 12 4l6 13M8.300 12h7.400', highlight: 'm9 11-6 6v3h9l3-3M22 12l-4.600 4.600a2 2 0 0 1-2.800 0l-5.200-5.200a2 2 0 0 1 0-2.800L14 4',
  left: 'M3 6h18M3 12h12M3 18h15', center: 'M3 6h18M6 12h12M4 18h16', right: 'M3 6h18M9 12h12M6 18h15', justify: 'M3 6h18M3 12h18M3 18h18',
  bullets: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01', numbers: 'M10 6h11M10 12h11M10 18h11M4 4v5M3 9h2.500M3 14.500c0-1 2.500-1 2.500.500S3 17 3 18.500h2.700', indent: 'M3 5h18M11 10h10M11 15h10M3 20h18M3 9l4 3.500L3 16', outdent: 'M3 5h18M11 10h10M11 15h10M3 20h18M7 9l-4 3.500L7 16',
  quote: 'M10 7H5v6h5zM10 13c0 2.500-1.500 4-4 4M20 7h-5v6h5zM20 13c0 2.500-1.500 4-4 4', verse: 'M8 5h8M5 10h14M8 15h8M10 20h4', divider: 'M3 12h6M15 12h6M12 9l3 3-3 3-3-3z',
  link: 'M10 13a5 5 0 0 0 7.500.500l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.500-.500l-3 3a5 5 0 0 0 7 7L12 19', image: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.500 10.500h.01M21 15l-5-5L5 20', video: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 9l5 3-5 3z', table: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16',
  clear: 'M4 7V4h16v3M5 20h6M13 4 8 20M15 15l5 5M20 15l-5 5', full: 'M8 3H3v5M21 8V3h-5M16 21h5v-5M3 16v5h5', small: 'M3 8h5V3M16 3v5h5M21 16h-5v5M8 21v-5H3', plus: 'M12 5v14M5 12h14', up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', swap: 'M3 12a9 9 0 0 1 15-6.700L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.700L3 16M3 21v-5h5', wide: 'M3 5v14M21 5v14M7 12h10M9.500 9.500 7 12l2.500 2.500M14.500 9.500 17 12l-2.500 2.500',
  wrapLeft: 'M3 5h8v8H3zM15 6h6M15 11h6M3 17h18M3 21h12', wrapRight: 'M13 5h8v8h-8zM3 6h6M3 11h6M3 17h18M3 21h12', middle: 'M8 7h8v8H8zM3 3h18M3 19h18',
};

const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={P[name]} /></svg>
);
export default Icon;
