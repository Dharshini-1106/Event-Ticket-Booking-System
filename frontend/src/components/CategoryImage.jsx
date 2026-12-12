import { useState } from 'react'

const categories = {
  concert: { image: '/images/event-categories/concert.svg', label: 'LIVE', fallback: 'from-violet-950 via-purple-800 to-fuchsia-500' },
  conference: { image: '/images/event-categories/conference.svg', label: 'IDEAS', fallback: 'from-teal-950 via-teal-700 to-cyan-500' },
  sports: { image: '/images/event-categories/sports.svg', label: 'PLAY', fallback: 'from-green-950 via-green-800 to-lime-500' },
  theatre: { image: '/images/event-categories/theatre.svg', label: 'STAGE', fallback: 'from-rose-950 via-red-800 to-orange-500' },
  workshop: { image: '/images/event-categories/workshop.svg', label: 'LEARN', fallback: 'from-blue-950 via-blue-800 to-cyan-500' },
  festival: { image: '/images/event-categories/festival.svg', label: 'CELEBRATE', fallback: 'from-amber-950 via-orange-700 to-pink-500' },
  exhibition: { image: '/images/event-categories/exhibition.svg', label: 'DISCOVER', fallback: 'from-cyan-950 via-sky-800 to-indigo-500' },
  comedy_show: { image: '/images/event-categories/comedy-show.svg', label: 'LAUGH', fallback: 'from-yellow-950 via-amber-700 to-rose-500' },
}

export default function CategoryImage({ category, className = '', imageFit = 'cover' }) {
  const key = String(category || '').toLowerCase()
  const details = categories[key] || { image: '', label: 'EVENT', fallback: 'from-slate-800 via-slate-700 to-blue-500' }
  const [failed, setFailed] = useState(false)

  return (
    <div className={`relative isolate flex items-center justify-center overflow-hidden bg-gradient-to-br ${details.fallback} ${className}`}>
      <span aria-hidden="true" className="select-none text-xs font-black tracking-[0.28em] text-white/80 drop-shadow-sm">{details.label}</span>
      {details.image && !failed && <img alt={`${category || 'Event'} event`} className={`absolute inset-0 h-full w-full ${imageFit === 'contain' ? 'object-contain' : 'object-cover'}`} loading="lazy" onError={() => setFailed(true)} src={details.image} />}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/30 via-transparent to-white/5" />
      <span className="sr-only">{category || 'Event'} category image</span>
    </div>
  )
}