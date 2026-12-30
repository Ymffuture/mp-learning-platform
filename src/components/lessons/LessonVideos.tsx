import { motion } from 'framer-motion'
import { ArrowUpRight, Clapperboard, Play } from 'lucide-react'
import { useState } from 'react'
import {
  getLessonVideos,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
  youtubeWatchUrl,
} from '@/lib/lesson-videos'
import { EASE_ROUTE } from '@/lib/motion'

export function LessonVideos({ subject, topic }: { subject: string; topic: string }) {
  const videos = getLessonVideos(subject, topic)
  const [playingId, setPlayingId] = useState<string | null>(null)
  if (!videos.length) return null

  return (
    <section className="panel mt-5 p-6 sm:p-8" aria-labelledby="lesson-videos-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Watch &amp; learn</p>
          <h2 id="lesson-videos-heading" className="mt-1 text-xl font-semibold sm:text-2xl">
            Video lessons for {topic}
          </h2>
        </div>
        <span className="tag flex-none">
          <Clapperboard size={12} aria-hidden="true" />
          {videos.length} videos
        </span>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">
        Watch these short lessons before or after reading the notes. Each teacher explains the same ideas from a
        different angle, so pick whichever one makes the topic click.
      </p>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {videos.map((video, index) => {
          const playing = playingId === video.youtubeId
          return (
            <motion.article
              key={video.youtubeId}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '0px 0px -8% 0px' }}
              transition={{ duration: 0.4, ease: EASE_ROUTE, delay: index * 0.06 }}
              className="flex flex-col overflow-hidden border border-line bg-white"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-navy">
                {playing ? (
                  <iframe
                    src={`${youtubeEmbedUrl(video.youtubeId)}?autoplay=1&rel=0`}
                    title={video.title}
                    className="absolute inset-0 h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlayingId(video.youtubeId)}
                    className="group absolute inset-0 h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-teal"
                    aria-label={`Play video: ${video.title}`}
                  >
                    <img
                      src={youtubeThumbnailUrl(video.youtubeId)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-navy/35 transition-colors group-hover:bg-navy/20">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/70 bg-navy/85 text-white transition-transform group-hover:scale-105">
                        <Play size={18} fill="currentColor" aria-hidden="true" />
                      </span>
                    </span>
                    <span className="absolute bottom-2 right-2 bg-navy/90 px-1.5 py-0.5 text-[0.68rem] font-semibold tabular-nums text-white">
                      {video.duration}
                    </span>
                  </button>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="font-display text-[0.9rem] font-semibold leading-snug text-navy">{video.title}</p>
                <p className="mt-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#6a7f91]">
                  {video.channel}
                </p>
                <a
                  href={youtubeWatchUrl(video.youtubeId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-teal-deep hover:text-navy"
                >
                  Open on YouTube
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </motion.article>
          )
        })}
      </div>
    </section>
  )
}
