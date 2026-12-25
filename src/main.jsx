import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const OCCASIONS = [
  { id: 'christmas', label: 'Christmas', emoji: '🎄', mark: '✦', accent: '#315849' },
  { id: 'newyear', label: 'New Year', emoji: '🎆', mark: '✧', accent: '#18364f' },
  { id: 'birthday', label: 'Birthday', emoji: '🎂', mark: '♡', accent: '#ba6258' },
  { id: 'congratulations', label: 'Congratulations', emoji: '🎉', mark: '★', accent: '#a07a28' },
  { id: 'custom', label: 'Custom', emoji: '✨', mark: '◎', accent: '#41756f' },
]

const OCCASION_COPY = {
  christmas: 'Wishing you a warm and wonder-filled Christmas.',
  newyear: 'Here’s to a bright and beautiful beginning.',
  birthday: 'May every wish find its way to you.',
  congratulations: 'Your moment deserves to be celebrated.',
  custom: 'A few words, kept especially for you.',
}

function encodeCard(card) {
  const bytes = new TextEncoder().encode(JSON.stringify(card))
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeCard(hash) {
  try {
    if (!hash || !hash.startsWith('#wish=')) return null
    const encoded = hash.slice(6).replace(/-/g, '+').replace(/_/g, '/')
    if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) return null
    const padded = encoded + '='.repeat((4 - (encoded.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    const card = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!card || typeof card !== 'object') return null
    if (!OCCASIONS.some((item) => item.id === card.occasion)) return null
    if (!['recipient', 'message', 'sender'].every((key) => typeof card[key] === 'string')) return null
    if (![card.recipient, card.message, card.sender].every((value) => value.trim().length > 0)) return null
    if (card.recipient.length > 80 || card.sender.length > 80) return null
    if (card.customLabel !== undefined && (typeof card.customLabel !== 'string' || card.customLabel.length > 40)) return null
    if (card.sound !== undefined && !['chime', 'melody', 'none'].includes(card.sound)) return null
    if (card.message.length > 500) return null
    return {
      ...card,
      customLabel: typeof card.customLabel === 'string' ? card.customLabel.trim() : '',
      sound: card.sound || 'none',
    }
  } catch {
    return null
  }
}

function removeInvalidShareHash() {
  if (!window.location.hash) return
  if (!decodeCard(window.location.hash)) {
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`)
  }
}

function occasionLabel(card) {
  if (card.occasion !== 'custom') return OCCASIONS.find((item) => item.id === card.occasion)?.label || 'Custom'
  return card.customLabel?.trim() || 'Custom'
}

let activeAudioContext = null

function stopGeneratedAudio() {
  if (activeAudioContext) {
    const context = activeAudioContext
    activeAudioContext = null
    context.close().catch(() => {})
  }
}

const SOUND_PATTERNS = {
  christmas: { notes: [392, 523.25, 493.88, 392], waveform: 'sine', rhythm: 0.31, filter: 1800 },
  newyear: { notes: [523.25, 659.25, 783.99, 1046.5], waveform: 'triangle', rhythm: 0.25, filter: 2600 },
  birthday: { notes: [392, 392, 440, 392, 523.25, 493.88], waveform: 'triangle', rhythm: 0.38, filter: 1400 },
  congratulations: { notes: [523.25, 659.25, 783.99, 659.25, 1046.5], waveform: 'sine', rhythm: 0.22, filter: 2200 },
  custom: { notes: [440, 554.37, 659.25, 554.37], waveform: 'sine', rhythm: 0.34, filter: 1700 },
}

function BrandMark({ compact = false }) {
  return (
    <div className={`brand ${compact ? 'brand--compact' : ''}`} aria-label="Life is short">
      <span className="brand-mark" aria-hidden="true">L</span>
      <span className="brand-name">Life is short</span>
    </div>
  )
}

function CreationForm({ onPreview }) {
  const [occasion, setOccasion] = useState('birthday')
  const [recipient, setRecipient] = useState('')
  const [message, setMessage] = useState('')
  const [sender, setSender] = useState('')
  const [customLabel, setCustomLabel] = useState('')
  const [sound, setSound] = useState('chime')
  const [soundPreviewing, setSoundPreviewing] = useState(false)
  const soundPreviewTimer = useRef(null)
  const [feedback, setFeedback] = useState('')
  const [feedbackKind, setFeedbackKind] = useState('')
  const selected = OCCASIONS.find((item) => item.id === occasion)

  const card = {
    occasion,
    customLabel: occasion === 'custom' ? customLabel.trim() || 'Custom' : '',
    recipient: recipient.trim(),
    message: message.trim(),
    sender: sender.trim(),
    sound,
  }

  function stopPreview() {
    stopGeneratedAudio()
    window.clearTimeout(soundPreviewTimer.current)
    setSoundPreviewing(false)
  }

  function previewSound() {
    stopPreview()
    if (sound === 'none') return
    const context = playGeneratedSound(sound, occasion)
    if (!context) return
    setSoundPreviewing(true)
    soundPreviewTimer.current = window.setTimeout(() => {
      stopGeneratedAudio()
      setSoundPreviewing(false)
    }, soundDuration(sound, occasion) * 1000)
  }

  useEffect(() => () => {
    window.clearTimeout(soundPreviewTimer.current)
    stopGeneratedAudio()
  }, [])

  function preview() {
    stopPreview()
    if (occasion === 'custom' && !customLabel.trim()) {
      setFeedback('Please name this occasion.')
      setFeedbackKind('error')
      return
    }
    if (!recipient.trim() || !message.trim() || !sender.trim()) {
      setFeedback('Please add a recipient, message, and sender.')
      setFeedbackKind('error')
      return
    }
    setFeedback('')
    onPreview(card)
  }

  async function copyLink() {
    if (occasion === 'custom' && !customLabel.trim()) {
      setFeedback('Name the occasion before copying your link.')
      setFeedbackKind('error')
      return
    }
    if (!recipient.trim() || !message.trim() || !sender.trim()) {
      setFeedback('Complete the card before copying your link.')
      setFeedbackKind('error')
      return
    }
    const url = `${window.location.origin}${window.location.pathname}#wish=${encodeCard(card)}`
    try {
      await navigator.clipboard.writeText(url)
      setFeedback('Share link copied.')
      setFeedbackKind('success')
    } catch {
      const textArea = document.createElement('textarea')
      textArea.value = url
      textArea.style.position = 'fixed'
      textArea.style.opacity = '0'
      textArea.setAttribute('readonly', '')
      textArea.setAttribute('aria-hidden', 'true')
      document.body.appendChild(textArea)
      textArea.select()
      try {
        document.execCommand('copy')
        setFeedback('Share link copied.')
        setFeedbackKind('success')
      } catch {
        setFeedback('Could not copy. Please copy the address from your browser.')
        setFeedbackKind('error')
      }
      textArea.remove()
    }
  }

  return (
    <main className="create-shell">
      <header className="create-header">
        <BrandMark />
        <p>Create a card for someone lovely</p>
      </header>

      <form className="card-form" onSubmit={(event) => { event.preventDefault(); preview() }} noValidate>
        <fieldset>
          <legend>Choose an occasion</legend>
          <div className="occasion-grid">
            {OCCASIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`occasion ${occasion === item.id ? 'occasion--active' : ''}`}
                style={{ '--occasion-accent': item.accent }}
                aria-pressed={occasion === item.id}
                onClick={() => { stopPreview(); setOccasion(item.id) }}
              >
                <span className="occasion-mark" aria-hidden="true">{item.mark}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {occasion === 'custom' && (
          <label className="custom-occasion-field">
            <span>Name this occasion</span>
            <input
              id="custom-occasion"
              value={customLabel}
              onChange={(event) => setCustomLabel(event.target.value)}
              placeholder="A little something"
              maxLength={40}
              required
              aria-label="Name this occasion"
            />
          </label>
        )}

        <div className="field-row">
          <label>
            <span>For</span>
            <input
              id="recipient"
              value={recipient}
              onChange={(event) => setRecipient(event.target.value)}
              placeholder="Recipient's name"
              maxLength={80}
              required
              autoComplete="name"
            />
          </label>
          <label>
            <span>From</span>
            <input
              id="sender"
              value={sender}
              onChange={(event) => setSender(event.target.value)}
              placeholder="Your name"
              maxLength={80}
              required
              autoComplete="name"
            />
          </label>
        </div>

        <label className="message-field">
          <span>Your message</span>
          <textarea
            id="card-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={OCCASION_COPY[occasion]}
            maxLength={500}
            rows={6}
            required
            aria-describedby="message-count"
          />
          <small id="message-count" aria-live="polite"><span>{message.length}</span> / 500</small>
        </label>

        <fieldset className="sound-field">
          <legend>Opening sound</legend>
          <div className="sound-options">
            {[
              ['chime', 'Soft chime'],
              ['melody', 'Little melody'],
              ['none', 'No sound'],
            ].map(([value, label]) => (
              <label key={value} className={sound === value ? 'sound-option--active' : ''}>
                <input type="radio" name="sound" value={value} checked={sound === value} onChange={() => { stopPreview(); setSound(value) }} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button
            className="sound-preview"
            type="button"
            onClick={soundPreviewing ? stopPreview : previewSound}
            disabled={sound === 'none' && !soundPreviewing}
          >
            {soundPreviewing ? 'Stop sound preview' : sound === 'none' ? 'Sound preview unavailable' : 'Preview selected sound'}
          </button>
        </fieldset>

        <p className="privacy">
          <span aria-hidden="true">◉</span>
          Anyone with the share link can read this card.
        </p>

        {feedback && <p className={`feedback feedback--${feedbackKind}`} role="status">{feedback}</p>}

        <div className="form-actions">
          <button className="button button--primary" type="submit">
            Preview card <span aria-hidden="true">↗</span>
          </button>
          <button className="button button--secondary" type="button" onClick={copyLink}>
            Copy share link
          </button>
        </div>
      </form>
    </main>
  )
}

function soundDuration(sound, occasion) {
  if (sound === 'none') return 0
  const pattern = SOUND_PATTERNS[occasion] || SOUND_PATTERNS.custom
  return Math.max(1.6, pattern.notes.length * pattern.rhythm + (sound === 'melody' ? 0.8 : 0.45))
}

function playGeneratedSound(sound, occasion, { rustle = false } = {}) {
  stopGeneratedAudio()
  if (sound === 'none' && !rustle) return null
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext) return null
  const context = new AudioContext()
  activeAudioContext = context
  context.resume().catch(() => {})
  const master = context.createGain()
  master.gain.setValueAtTime(0.0001, context.currentTime)
  master.gain.exponentialRampToValueAtTime(0.18, context.currentTime + 0.02)
  master.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + Math.max(0.5, soundDuration(sound, occasion)))
  master.connect(context.destination)

  if (sound !== 'none') {
    const pattern = SOUND_PATTERNS[occasion] || SOUND_PATTERNS.custom
    const notes = sound === 'melody' ? pattern.notes : pattern.notes.slice(0, 2)

    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const toneFilter = context.createBiquadFilter()
      const gain = context.createGain()
      const start = context.currentTime + index * pattern.rhythm
      oscillator.type = pattern.waveform
      oscillator.frequency.value = frequency
      toneFilter.type = 'lowpass'
      toneFilter.frequency.value = pattern.filter
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (sound === 'melody' ? 0.42 : 0.7))
      oscillator.connect(toneFilter)
      toneFilter.connect(gain)
      gain.connect(master)
      oscillator.start(start)
      oscillator.stop(start + (sound === 'melody' ? 0.45 : 0.75))
    })
  }

  if (rustle) {
    const duration = 0.42
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length)
    }
    const noise = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const rustleGain = context.createGain()
    noise.buffer = buffer
    filter.type = 'bandpass'
    filter.frequency.value = 1600
    filter.Q.value = 0.6
    rustleGain.gain.setValueAtTime(0.0001, context.currentTime)
    rustleGain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + 0.06)
    rustleGain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration)
    noise.connect(filter)
    filter.connect(rustleGain)
    rustleGain.connect(context.destination)
    noise.start(context.currentTime)
    noise.stop(context.currentTime + duration)
  }
  return context
}

function Confetti({ occasion }) {
  const colors = {
    christmas: ['#315849', '#a13d35', '#d9c58a', '#fff'],
    newyear: ['#18364f', '#c8a95a', '#f1dfac', '#fff'],
    birthday: ['#ba6258', '#e7a5a0', '#f1cf79', '#fff'],
    congratulations: ['#a07a28', '#d7bd70', '#41756f', '#fff'],
    custom: ['#41756f', '#c6785d', '#d6c58e', '#fff'],
  }[occasion] || ['#41756f', '#c6785d', '#d6c58e', '#fff']
  return (
    <div className={`confetti ${occasion === 'christmas' ? 'confetti--snow' : ''}`} aria-hidden="true">
      {Array.from({ length: 42 }, (_, index) => (
        <i
          key={index}
          style={{
            '--x': `${(index * 37) % 100}%`,
            '--delay': `${(index % 9) * 0.09}s`,
            '--duration': `${2.3 + (index % 6) * 0.18}s`,
            '--color': colors[index % colors.length],
            '--shape': occasion === 'christmas' ? '50%' : occasion === 'newyear' ? '0' : `${index % 2 ? '50%' : '0'}`,
            '--drift': `${((index % 7) - 3) * 18}px`,
          }}
        >{occasion === 'christmas' ? '❄' : ''}</i>
      ))}
    </div>
  )
}

function EnvelopeView({ card, preview, onCreate }) {
  const [opened, setOpened] = useState(false)
  const [muted, setMuted] = useState(card.sound === 'none')
  const audioRef = useRef(null)
  const replayTimer = useRef(null)
  const occasion = OCCASIONS.find((item) => item.id === card.occasion) || OCCASIONS[4]

  function stopSound() {
    stopGeneratedAudio()
    audioRef.current = null
  }

  function beginOpening() {
    stopSound()
    if (!muted && card.sound !== 'none') {
      audioRef.current = playGeneratedSound(card.sound, card.occasion, { rustle: true })
    }
    setOpened(true)
  }

  function openCard() {
    if (!opened) beginOpening()
  }

  function replay() {
    stopSound()
    setOpened(false)
    window.clearTimeout(replayTimer.current)
    replayTimer.current = window.setTimeout(beginOpening, 50)
  }

  function toggleMute() {
    stopSound()
    setMuted((value) => !value)
  }

  useEffect(() => () => {
    stopSound()
    window.clearTimeout(replayTimer.current)
  }, [])

  return (
    <main className={`sealed-shell sealed-shell--${occasion.id}`}>
      {opened && <Confetti occasion={card.occasion} />}
      <header className="sealed-header">
        <BrandMark compact />
        {preview && <span className="preview-label">Preview</span>}
      </header>

      <section className={`envelope-stage ${opened ? 'envelope-stage--open' : ''}`}>
        <div
          className="envelope"
          role="button"
          tabIndex={0}
          aria-label={opened ? 'Greeting card opened' : 'Open greeting card'}
          aria-expanded={opened}
          onClick={openCard}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              openCard()
            }
          }}
        >
          <div className="flap" aria-hidden="true" />
          <div className="pocket" aria-hidden="true" />
          {!opened && (
            <div className="envelope-address" aria-hidden="true">
              <span>{occasion.emoji}</span>
              <span>For {card.recipient}</span>
            </div>
          )}
          {!opened && (
            <div className="wax-seal" aria-hidden="true">
              <span>{occasion.mark}</span>
            </div>
          )}

          <article className="letter" aria-live="polite" aria-hidden={!opened}>
            <span className="letter-ornament" aria-hidden="true">{occasion.emoji} {occasion.mark}</span>
            <p className="occasion-title">{occasionLabel(card)}</p>
            <p className="letter-to">To {card.recipient}</p>
            <p className="letter-message">{card.message}</p>
            <p className="letter-from">With love,<br /><strong>{card.sender}</strong></p>
          </article>
        </div>

        {!opened && (
          <button className="open-prompt" type="button" onClick={openCard}>
            <span>Tap to open</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </section>

      {opened && (
        <nav className="card-actions" aria-label="Card actions">
          <button type="button" onClick={replay}>Replay</button>
          {card.sound === 'none'
            ? <button type="button" disabled>No sound</button>
            : <button type="button" onClick={toggleMute}>{muted ? 'Sound on' : 'Mute'}</button>}
          <button type="button" onClick={onCreate}>Create your own</button>
        </nav>
      )}
    </main>
  )
}

function App() {
  const [sharedCard, setSharedCard] = useState(() => {
    removeInvalidShareHash()
    return decodeCard(window.location.hash)
  })
  const [previewCard, setPreviewCard] = useState(null)

  useEffect(() => {
    const syncFromLocation = () => {
      removeInvalidShareHash()
      setPreviewCard(null)
      setSharedCard(decodeCard(window.location.hash))
    }
    window.addEventListener('hashchange', syncFromLocation)
    window.addEventListener('popstate', syncFromLocation)
    return () => {
      window.removeEventListener('hashchange', syncFromLocation)
      window.removeEventListener('popstate', syncFromLocation)
    }
  }, [])

  function clearToCreate() {
    setPreviewCard(null)
    setSharedCard(null)
    window.history.pushState({}, '', `${window.location.pathname}${window.location.search}`)
  }

  if (sharedCard) {
    return <EnvelopeView card={sharedCard} preview={false} onCreate={clearToCreate} />
  }
  if (previewCard) {
    return <EnvelopeView card={previewCard} preview onCreate={clearToCreate} />
  }
  return <CreationForm onPreview={setPreviewCard} />
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
