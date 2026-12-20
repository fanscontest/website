'use client'
import {useParams} from 'next/navigation'
export default function MissingSpace() {
  const id = useParams<{id:string}>()?.id
  return <main className="info-page wrap" id="main"><h1>Space unavailable</h1><p>Sign in to check your membership or use a Space invitation.</p>
    {id && <a className="button plum" href={'/spaces/'+encodeURIComponent(id)}>Check member access</a>}</main>
}
