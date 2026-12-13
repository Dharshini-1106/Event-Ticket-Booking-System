import './AuthLayout.css'

export default function AuthLayout({ children, mode = 'login' }) {
  const signup = mode === 'signup'
  return <main className={`auth-shell auth-${mode}`}><div className="auth-frame">
    <aside className="auth-story">
      <div className="auth-brand"><span className="brand-ticket">★</span><span>Event<span>ly</span><small>Book · Enjoy · Remember</small></span></div>
      {signup ? <><div className="story-copy signup-copy"><p className="script-line">Join the</p><h1><em>Evently</em> Family!</h1><p>Create your account and unlock<br/>a world of amazing events!</p><span className="outline-heart">♡</span></div><div className="signup-perks"><span>🎟<b>Book<br/>Tickets</b></span><span>⚡<b>Get Instant<br/>Confirmation</b></span><span>★<b>Create<br/>Memories</b></span></div></> : <><div className="story-copy"><h1>Your Next</h1><p className="script-line">Unforgettable</p><h2>Experience Awaits!</h2><p>Discover amazing concerts, sports,<br/>conferences and more. Book your tickets<br/>in just a few clicks!</p></div><div className="story-features"><span>▦　 Live<br/>　　 Events</span><span>ϟ　 Instant<br/>　　 Booking</span><span>✓　 Secure &<br/>　　 Trusted</span></div><p className="story-tagline">Let’s Make Memories Together ♡</p></>}
    </aside><section className="auth-panel"><div className="auth-card">{children}</div></section>
  </div></main>
}
