import { useState, type FormEvent } from 'react'
import { deckCounts } from '../game/cards'
import { CEILING_MAX, CEILING_MIN, MAX_SEATS, MIN_SEATS } from '../game/rules'
import { cleanCode, cleanName, MAX_NAME_LENGTH, validCode, validName } from '../net/messages'
import { Card, valueLabel } from './Card'

export function Wordmark() {
  return <span className="wordmark"><span className="brand-mark" aria-hidden="true">✦</span> Devil Slop</span>
}

interface HomeProps {
  invite: string
  onEnter: (name: string, code?: string) => void
}

export function Home({ invite, onEnter }: HomeProps) {
  const [joining, setJoining] = useState(Boolean(invite))
  const [name, setName] = useState('')
  const [code, setCode] = useState(invite)
  const [error, setError] = useState('')

  function enter(event: FormEvent) {
    event.preventDefault()
    const nickname = cleanName(name)
    if (!validName(nickname)) return setError('Enter a name of 1–20 characters.')
    const roomCode = cleanCode(code)
    if (joining && !validCode(roomCode)) return setError('Enter a valid six-character room code.')
    onEnter(nickname, joining ? roomCode : undefined)
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <Wordmark />
        <a className="subtle-button" href="#rules">How to play <span aria-hidden="true">↘</span></a>
      </header>
      <main>
        <section className="hero" aria-labelledby="title">
          <div className="hero-content">
            <p className="eyebrow"><span className="live-dot" /> A CARD GAME FOR {MIN_SEATS}–{MAX_SEATS} FRIENDS</p>
            <h1 id="title">Devil<br /><em>Slop.</em></h1>
            <p className="hero-copy">Show one card. Hit or stay. Bet that you can get closer to the roll than your friends.</p>

            <div className="entry-panel">
              <div className="mode-switch" role="group" aria-label="Room action">
                <button type="button" aria-pressed={!joining} onClick={() => { setJoining(false); setError('') }}>Host game</button>
                <button type="button" aria-pressed={joining} onClick={() => { setJoining(true); setError('') }}>Join game</button>
              </div>
              <form className={joining ? 'entry-form joining' : 'entry-form'} onSubmit={enter}>
                <label>Your name
                  <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. John" maxLength={MAX_NAME_LENGTH} autoComplete="nickname" required />
                </label>
                {joining && <label>Room code
                  <input className="code-input" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="ABC123" maxLength={12} autoCapitalize="characters" autoCorrect="off" spellCheck={false} required />
                </label>}
                <button className="button primary" type="submit">{joining ? 'Join room' : 'Create room'} <span aria-hidden="true">↗</span></button>
                {error && <p className="error" role="alert">{error}</p>}
              </form>
            </div>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="art-frame" />
            <div className="art-orbit orbit-wide" />
            <div className="art-orbit orbit-tall" />
            <span className="art-star star-top">✦</span>
            <span className="art-star star-right">✧</span>
            <span className="art-star star-left">✧</span>
            <span className="art-star star-bottom">✦</span>
            <div className="art-card art-card-left"><Card card={null} /></div>
            <div className="art-card art-card-right"><Card card={{ id: 34, value: -1 }} /></div>
            <div className="art-card art-card-front"><Card card={{ id: 0, value: 7 }} /></div>
            <div className="art-die"><span>{CEILING_MAX}</span></div>
          </div>
        </section>

        <section id="rules" className="rules-section" aria-labelledby="rules-title">
          <h2 id="rules-title">How to play</h2>
          <ol className="rules-grid">
            <li><strong>Roll &amp; reveal</strong><p>Start with 40 tokens and ante 1 each hand. An eight-sided die sets the ceiling from {CEILING_MIN} to {CEILING_MAX}. Get three cards and show one to the table.</p></li>
            <li><strong>Bet &amp; draw</strong><p>Bet after everyone reveals. Take turns drawing face-up cards, or stay to lock your hand. A −1 can bring a bust back under the ceiling.</p></li>
            <li><strong>Finish the hand</strong><p>Bet once more. The highest total at or below the ceiling wins. More cards break a tie, then tied hands split the pot.</p></li>
          </ol>
          <p className="rules-note">If everyone else folds, you win even with a bust. If every remaining hand busts at showdown, wagers are returned.</p>
          <details className="deck-details">
            <summary>The 35-card deck</summary>
            <ul className="flex flex-wrap gap-2">
              {deckCounts.map(([value, count]) => <li key={value}><strong>{valueLabel(value)}</strong> × {count}</li>)}
            </ul>
          </details>
        </section>
      </main>
    </div>
  )
}
