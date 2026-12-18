import { type FormEvent, useEffect, useRef, useState } from 'react'

/**
 * A way to get your own report from anyone else's page, so a shared link leads straight
 * to the visitor's own. On wide screens the box is always there; on phones there's no room
 * beside the logo, so a button opens it in a row underneath.
 */
export function HeaderStart({ onSubmit }: { onSubmit: (user: string) => void }) {
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const user = String(new FormData(event.currentTarget).get('user')).trim()
    if (!user) return
    event.currentTarget.reset()
    setOpen(false)
    onSubmit(user)
  }
  return (
    <div className={`mine ${open ? 'open' : ''}`}>
      <button type="button" className="toggle" aria-expanded={open} aria-controls="mine-form" onClick={() => setOpen((o) => !o)}>
        {open ? 'Cancel' : 'Get yours'}
      </button>
      <form id="mine-form" onSubmit={submit}>
        <input
          ref={input}
          name="user"
          aria-label="Your Last.fm username"
          placeholder="Your Last.fm username"
          required
          autoCapitalize="none"
          autoComplete="username"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
        />
        <button type="submit">Get yours</button>
      </form>
    </div>
  )
}
