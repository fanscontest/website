'use client'
import {useParams} from 'next/navigation'
export default function MissingContest() {
  const id = useParams<{id:string}>()?.id
  return <main className="info-page wrap" id="main"><h1>Contest unavailable</h1><p>If you were invited to a restricted Space, sign in to check access.</p>
    {id && <a className="button plum" href={'/contest/'+encodeURIComponent(id)+'?view=member'}>Check member access</a>}</main>
}
