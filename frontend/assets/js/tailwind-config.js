/* Konfigurasi tema Tailwind Play CDN — palet Domino's (merah, biru, navy, putih). */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        domino: {
          red: '#E31837',
          redDark: '#B3122B',
          redSoft: '#FDECEE',
          blue: '#006491',
          blueDark: '#004E73',
          blueSoft: '#E6F2F8',
          navy: '#0B1F3A',
          navyLight: '#132B4F',
          navySoft: '#1B3763',
          soft: '#F4F6FA'
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.03), 0 10px 28px -20px rgba(11, 31, 58, 0.18)',
        pop: '0 32px 80px -24px rgba(5, 15, 30, 0.55)'
      }
    }
  }
};
