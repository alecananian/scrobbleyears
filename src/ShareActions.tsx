import { type FormEvent, useEffect, useState } from 'react'
import type { Friend, FriendsResponse } from '../shared/api.ts'

interface ShareActionsProps {
  /** Address of this page, without the site name. */
  path: string
  draw: () => Promise<File>
  /** False while there's nothing finished to draw yet. */
  ready?: boolean
  compareLabel: string
  onCompare: (user: string) => void
  /** Whose Last.fm friends to suggest. */
  friendsOf: string
  /** The address of the comparison with someone, so suggestions are real links. */
  compareUrl: (user: string) => string
  /** People not to suggest, because they're already on the page. */
  skip?: string[]
}

/** Friends lists already fetched this visit, so reopening the form is instant. */
const known = new Map<string, Promise<Friend[]>>()

function loadFriends(user: string): Promise<Friend[]> {
  const key = user.toLowerCase()
  let list = known.get(key)
  if (!list) {
    list = fetch(`/api/friends?${new URLSearchParams({ user })}`)
      .then((r) => r.json() as Promise<FriendsResponse>)
      .then((body) => (body.status === 'done' ? body.friends : []))
      .catch(() => [])
    // A failure shouldn't stick: forget it so the next open tries again.
    list.then((friends) => friends.length || known.delete(key))
    known.set(key, list)
  }
  return list
}

/** Friends to suggest, or null while they load. */
function useFriends(user: string, wanted: boolean): Friend[] | null {
  const [found, setFound] = useState<{ user: string; friends: Friend[] } | null>(null)
  useEffect(() => {
    if (!wanted) return
    let live = true
    loadFriends(user).then((friends) => live && setFound({ user, friends }))
    return () => {
      live = false
    }
  }, [user, wanted])
  return found?.user === user ? found.friends : null
}

export function ShareActions({ path, draw, ready = true, compareLabel, onCompare, friendsOf, compareUrl, skip = [] }: ShareActionsProps) {
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const friends = useFriends(friendsOf, asking)
  const away = new Set([friendsOf, ...skip].map((name) => name.toLowerCase()))
  const search = typed.trim().toLowerCase()
  const suggestions = (friends ?? []).filter(
    (f) =>
      !away.has(f.name.toLowerCase()) &&
      (!search || f.name.toLowerCase().includes(search) || f.realname?.toLowerCase().includes(search)),
  )
  const pick = (user: string) => {
    setAsking(false)
    setTyped('')
    onCompare(user)
  }
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 4000)
    return () => clearTimeout(timer)
  }, [note])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${path}`)
      setNote('Link copied')
    } catch {
      setNote('Couldn’t copy. The link is in your address bar.')
    }
  }
  const saveImage = async () => {
    try {
      const file = await draw()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
      setNote('Image saved')
    } catch {
      setNote('Couldn’t create the image.')
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const user = typed.trim()
    if (user) pick(user)
  }
  return (
    <div className="share">
      <div className="actions">
        <button type="button" onClick={copyLink}>Copy link</button>
        <button type="button" onClick={saveImage} disabled={!ready}>Save image</button>
        <button type="button" aria-expanded={asking} onClick={() => setAsking((a) => !a)}>{compareLabel}</button>
        <span role="status">{note}</span>
      </div>
      {asking && (
        <div className="versus">
          {friends === null ? (
            <p className="hint">Finding {friendsOf}’s friends…</p>
          ) : (
            friends.some((f) => !away.has(f.name.toLowerCase())) && (
              <div className="friends">
                <p className="hint">{friendsOf}’s friends on Last.fm</p>
                {suggestions.length ? (
                  <ul>
                    {suggestions.map((f) => (
                      <li key={f.name}>
                        <a
                          href={compareUrl(f.name)}
                          onClick={(e) => {
                            // Let the browser open new tabs and windows itself.
                            if (e.metaKey || e.ctrlKey || e.shiftKey) return
                            e.preventDefault()
                            pick(f.name)
                          }}
                        >
                          <Avatar {...f} />
                          {f.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>None of their friends match. Press Go to compare with “{typed.trim()}”.</p>
                )}
              </div>
            )
          )}
          <form onSubmit={submit}>
            <input
              name="versus"
              aria-label="Last.fm username to compare with"
              placeholder={friends?.length ? 'Or type any username' : 'Last.fm username'}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              required
              autoFocus
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={40}
            />
            <button type="submit">Go</button>
          </form>
        </div>
      )}
    </div>
  )
}

/** A friend's picture, or their initial when they have none or it won't load. */
function Avatar({ name, image }: Friend) {
  const [broken, setBroken] = useState(false)
  return image && !broken ? (
    <img src={image} alt="" onError={() => setBroken(true)} />
  ) : (
    <span aria-hidden="true">{name[0]}</span>
  )
}
