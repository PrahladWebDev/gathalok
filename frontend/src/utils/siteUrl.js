// The public address of the website. In a browser it is simply where the page
// was loaded from. The desktop app loads the same code from app://gathalok, so
// its build sets REACT_APP_SITE_URL and shared links still point at the website.
export const SITE_URL = (process.env.REACT_APP_SITE_URL || window.location.origin).replace(/\/$/, '');

// The website address of the page that is open now.
export const currentPageUrl = () => `${SITE_URL}${window.location.pathname}${window.location.search}`;
