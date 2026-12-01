export const metadata = { title: 'Help centre' }
export default function Help() {
  return (
    <main id="main" className="info-page wrap">
      <article>
        <h1>Help centre</h1>
        <section id="fan-guide">
          <h2>Fan guide</h2>
          <p>
            Get Fans Contest on your phone and find a Space that shares your
            interests. Open a contest to see its host, format, schedule and
            rewards. You can also follow the results and explore released
            creative entries.
          </p>
          <a href="/#download">Get the app ↗</a>
        </section>
        <section id="contest-rules">
          <h2>Contest rules</h2>
          <p>
            Each host sets the entry window, eligibility and rewards for their
            contest. Check the contest details before you enter. Prediction
            picks close at the displayed deadline. For Code Swap, enrol before
            enrolment closes and exchange codes with a member of your assigned
            group when play opens.
          </p>
          <a href="/terms">Read the terms</a>
        </section>
        <section>
          <h2>Contact support</h2>
          <a href="mailto:contact@fanscontest.com">contact@fanscontest.com</a>
        </section>
      </article>
    </main>
  )
}
