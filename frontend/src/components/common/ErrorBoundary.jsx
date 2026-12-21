import React from 'react';

// Catches a crash anywhere in the page and shows a calm "try again" screen
// instead of a blank white page. Plain colours on purpose: the theme itself
// might be what failed.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('GathaLok crashed:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    // Plain words in the chosen language; the language context may be what crashed.
    const hi = document.documentElement.dataset.ui === 'hi';
    return (
      <div style={{ minHeight: '100vh', background: '#0B1E2D', color: '#F5E6C4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>🪔</div>
        <h1 style={{ fontSize: '1.5rem', margin: 0 }}>{hi ? 'कहानी रास्ता भटक गई' : 'The tale took a wrong turn'}</h1>
        <p style={{ color: '#C9B996', maxWidth: 420, lineHeight: 1.6, marginTop: '0.75rem' }}>
          {hi ? 'इस पेज पर कुछ गड़बड़ हो गई। आपके बुकमार्क और ड्राफ़्ट सुरक्षित हैं।' : 'Something went wrong on this page. Your bookmarks and drafts are safe.'}
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" onClick={() => window.location.reload()}
            style={{ background: '#C9A227', color: '#1A1205', border: 0, borderRadius: 999, padding: '0.75rem 1.5rem', fontWeight: 700, cursor: 'pointer' }}>
            {hi ? 'पेज दोबारा लोड करें' : 'Reload the page'}
          </button>
          <a href="/" style={{ color: '#C9B996', padding: '0.75rem 1rem' }}>{hi ? 'होम पर जाएँ' : 'Go to Home'}</a>
        </div>
      </div>
    );
  }
}
