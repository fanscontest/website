import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLegalPages } from '@/components/legal-pages'

export const dynamicParams = false
export function generateStaticParams() {
  return getLegalPages().map(({ slug }) => ({ slug }))
}
type Props = { params: Promise<{ slug: string }> }
async function documentFor({ params }: Props) {
  const { slug } = await params
  const page = getLegalPages().find((item) => item.slug === slug)
  if (!page) notFound()
  return page
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { metadata } = await documentFor(props)
  return { title: metadata.title, description: metadata.summary }
}
export default async function LegalPage(props: Props) {
  const page = await documentFor(props)
  return (
    <main className="info-page wrap" id="main">
      <article>
        <p className="kicker">Legal</p>
        <h1>{page.metadata.title}</h1>
        <p>{page.metadata.summary}</p>
        <small>Last updated {page.metadata.updatedAt}</small>
        <hr />
        {page.content.split(/\n\s*\n/).map((text, index) => (
          <p key={index}>{text}</p>
        ))}
      </article>
    </main>
  )
}
