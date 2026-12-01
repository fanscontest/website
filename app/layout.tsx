import type { Metadata } from 'next'
import { Header, Footer } from '@/components/site-chrome'
import './site.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://fanscontest.com'),
  title: {
    default: 'Fans Contest · Play together. Anywhere.',
    template: '%s · Fans Contest',
  },
  description:
    'Play social contests, judge creative entries and cheer on friends. Start a Space for your group chat, or bring your fans together and reward them.',
  openGraph: {
    siteName: 'Fans Contest',
    type: 'website',
    images: [
      {
        url: '/images/four-friends.jpg',
        alt: 'Four friends sharing a contest moment from different homes',
      },
    ],
  },
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body id="top">
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  )
}
