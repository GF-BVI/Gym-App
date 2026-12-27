import { CHANNELS, videoUrl, type Video } from '../data/videos';
import { fmtTime } from './kit';

/** A link to a video on YouTube, always with its channel. */
export const VideoLink = ({ video }: { video: Video }) => (
  <a className="video" href={videoUrl(video)} target="_blank" rel="noreferrer">
    <b>{video.title}</b><small>{CHANNELS[video.by].name} on YouTube{video.secs ? `, ${fmtTime(video.secs)}` : ''}</small>
  </a>
);
