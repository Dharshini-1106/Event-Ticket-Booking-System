import './LandingPage.css'

const categories = [
  { title: 'Concerts', image: '/images/event-categories/concert.svg', icon: '♫' },
  { title: 'Sports', image: '/images/event-categories/sports.svg', icon: '🏆' },
  { title: 'Conferences', image: '/images/event-categories/conference.svg', icon: '♟' },
  { title: 'Theatre', image: '/images/event-categories/theatre.svg', icon: '🎭' },
  { title: 'Comedy', image: '/images/event-categories/comedy-show.svg', icon: '☻' },
]

export default function LandingPage() {
  return <main className="landing-page">
    <section className="landing-hero">
      <header className="landing-header">
        <a aria-label="Evently home" className="landing-brand" href="/"><span className="landing-ticket">★</span><span>Event<span>ly</span><small>Book · Enjoy · Remember</small></span></a>
      </header>
      <div className="landing-hero-image" aria-hidden="true" />
      <div className="landing-copy">
        <p className="landing-kicker">YOUR MOMENT STARTS HERE</p>
        <h1>Your Next<br/><em>Unforgettable</em><br/>Event Awaits!</h1>
        <span className="landing-swoosh" aria-hidden="true" />
        <p className="landing-description">Discover amazing concerts, sports, conferences<br className="desktop-break"/> and more. Book your tickets with ease!</p>
        <div className="landing-actions"><a className="landing-primary" href="/login">🎟　Login to Explore <span>→</span></a><a className="landing-secondary" href="/register">🚀　Sign Up</a></div>
      </div>
      <div className="floating-ticket" aria-hidden="true"><b>★　Evently</b><small>DREAM · BOOK · ENJOY</small></div>
      <div className="landing-wave" aria-hidden="true" />
    </section>
    <section className="landing-benefits" aria-label="Why book with Evently"><div><span>🛡️</span><p><b>Secure &amp; Trusted</b><small>Your safety, our priority</small></p></div><div><span>⚡</span><p><b>Instant Booking</b><small>Book tickets in seconds</small></p></div><div><span>🎧</span><p><b>24/7 Support</b><small>We're always here to help</small></p></div><div><span>⭐</span><p><b>Amazing Events</b><small>Concerts, Sports &amp; More</small></p></div></section>
    <section className="landing-categories"><h2><span />★ Popular Categories <span /></h2><div className="category-grid">{categories.map(category=><a className="landing-category" href="/login" key={category.title}><img alt="" src={category.image}/><span className="category-shade"/><b><i>{category.icon}</i>{category.title}</b><span className="category-arrow">→</span></a>)}</div></section>
  </main>
}
