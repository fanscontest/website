export function Header() {
  return (
    <header>
      <div className="wrap bar">
        <a className="brand" href="/">
          <img alt="" src="/images/fans-contest-192.png" />
          Fans Contest
        </a>
        <nav aria-label="Main navigation">
          <a href="/#play">Explore contests</a>
          <a href="/#brand-space">Brands &amp; creators</a>
          <a href="/#boards">Community</a>
        </nav>
        <a className="button plum top-cta" href="/#download">
          Get the app ↗
        </a>
      </div>
    </header>
  )
}
export function Footer() {
  return (
    <footer className="full-footer" id="download">
      <div className="wrap">
        <div className="foot-main">
          <div>
            <h2>
              Join the family<span>.</span>
            </h2>
            <p>
              Find a Space that loves what you love, or start one with your
              friends.
            </p>
          </div>
          <div className="stores">
            <a
              className="button yellow"
              href="https://apps.apple.com/us/app/fans-contest/id1660521129"
            >
              App Store ↗
            </a>
            <a
              className="button outline"
              href="https://play.google.com/store/apps/details?id=com.fanscontest"
            >
              Google Play ↗
            </a>
          </div>
        </div>
        <div className="footer-links">
          <a className="brand" href="/">
            <img alt="" src="/images/fans-contest-192.png" />
            Fans Contest
          </a>
          <nav aria-label="Discover">
            <h3>Discover</h3>
            <a href="/#hosts">Spaces</a>
            <a href="/#play">Browse contests</a>
            <a href="/#boards">Community standings</a>
          </nav>
          <nav aria-label="For hosts">
            <h3>For hosts</h3>
            <a href="/#hosts">Hosting with friends</a>
            <a href="/#brand-space">Brand &amp; creator Spaces</a>
            <a href="/#zones">Submission zones</a>
            <a href="/#tournaments">Tournaments</a>
          </nav>
          <nav aria-label="Help">
            <h3>Help</h3>
            <a href="/help">Help centre</a>
            <a href="/help#fan-guide">Fan guide</a>
            <a href="/help#contest-rules">Contest rules</a>
            <a href="mailto:contact@fanscontest.com">Contact support</a>
          </nav>
        </div>
        <nav className="legal" aria-label="Legal and downloads">
          <details>
            <summary>Get the app</summary>
            <a href="https://apps.apple.com/us/app/fans-contest/id1660521129">
              App Store
            </a>
            <a href="https://play.google.com/store/apps/details?id=com.fanscontest">
              Google Play
            </a>
          </details>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="/cookies">Cookies</a>
          <a href="/disclaimer">Disclaimer</a>
          <a href="/imprint">Imprint</a>
          <a href="https://qaragon.com">powered by QARAGON</a>
          <a href="#top">Back to top ↑</a>
        </nav>
      </div>
    </footer>
  )
}
