import { Component, useEffect, useState, type ReactNode } from 'react';
import { allPhotos } from '../logic/photos';
import { backupName, canShareFiles, download, fullBackup, shareable, readBackup, restorePhotoList, today, type Backup } from '../logic/backup';
import { dropProblemCopy, getState, lastBackup, noteBackup, problemCopy, rawData, restoreState, useStore } from '../logic/store';
import { ConfirmButton } from './kit';

const days = (n: number) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);

/** Shown in place of a blank screen when something breaks. */
export class Rescue extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  retry = () => this.setState({ failed: false });
  componentDidMount() { addEventListener('hashchange', this.retry); }
  componentWillUnmount() { removeEventListener('hashchange', this.retry); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="stack">
        <h1>Something went wrong</h1>
        <p>This screen could not be shown. Your data is still on this phone. Save a copy first, then go back to Today.</p>
        <button className="primary" onClick={() => download(rawData(), `gym-app-rescue-${today()}.json`)}>Save a copy of my data</button>
        <button onClick={() => { location.hash = '#today'; location.reload(); }}>Go to Today</button>
        <details><summary>Restore a backup</summary><Restore /></details>
      </main>
    );
  }
}

/** Says so when saved data could not be read, instead of looking like a fresh start. */
export function DataProblem() {
  const s = useStore();
  const copy = problemCopy();
  if (!copy) return null;
  return (
    <section className="note" role="alert">
      <h2>{s.profiles.length ? 'Some saved records were damaged' : 'Your saved data could not be read'}</h2>
      <p>{s.profiles.length ? 'They were left out, and everything else is here.' : 'The app started empty, but nothing was thrown away.'} The original is kept on this phone. Save it to a file{s.profiles.length ? '' : ', or restore your last backup below'}.</p>
      <div className="actions">
        <button onClick={() => download(copy, `gym-app-original-${today()}.json`)}>Save the original</button>
        <ConfirmButton ask="Tap again to delete the original" onConfirm={dropProblemCopy}>Delete the original</ConfirmButton>
      </div>
    </section>
  );
}

export function Restore() {
  const [read, setRead] = useState<Backup | null>(null);
  const [paste, setPaste] = useState('');
  const [note, setNote] = useState('');
  const look = (text: string) => {
    const b = text.trim() ? readBackup(text) : null;
    setRead(b);
    setNote(!text.trim() || b ? '' : 'That is not a Gym App backup. Nothing was changed.');
  };
  const load = async (b: Backup) => {
    if (!restoreState(b.state)) return setNote('This phone has no room for that backup, so nothing was changed. Free up space and try again.');
    setRead(null);
    setPaste('');
    let photos = '';
    if (b.photos.length) {
      try { photos = ` with photos: ${await restorePhotoList(b.photos, b.state)}`; } catch { photos = ', but not all photos fitted on this phone'; }
    }
    setNote(`Backup restored${photos}.${b.dropped ? ` ${b.dropped} damaged record${b.dropped === 1 ? ' was' : 's were'} left out.` : ''}`);
  };
  const s = read?.state;
  return (
    <div className="stack">
      <p>This replaces everything on this phone, for all profiles.</p>
      <label className="field"><span>Backup file, from this phone or Google Drive</span><input type="file" accept="application/json,text/plain,.json,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) look(await f.text()); }} /></label>
      <label className="field"><span>Or paste it here</span><textarea rows={3} value={paste} onChange={(e) => { setPaste(e.target.value); look(e.target.value); }} /></label>
      {read && s && <>
        <p>In this backup: {new Intl.ListFormat('en').format(s.profiles.map((p) => p.name))}, {s.sessions.length} workouts, {s.runs.length} runs, {s.rides.length} rides{read.photos.length ? `, ${read.photos.length} photo${read.photos.length === 1 ? '' : 's'}` : ''}.</p>
        <ConfirmButton className="" ask="Tap again to replace everything" onConfirm={() => void load(read)}>Restore</ConfirmButton>
      </>}
      {note && <p className="note" role="status">{note}</p>}
    </div>
  );
}

/** Whether the browser promised not to clear the data when space runs low. */
function Protected() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setOn, () => {}); }, []);
  if (on === null) return null;
  return on ? <p className="small">Storage is protected: this browser won't clear your data when the phone runs low on space.</p>
    : <p className="small">Storage is not protected, so this browser may clear your data when the phone runs low on space. Installing the app on your home screen usually helps. <button className="link" onClick={() => void navigator.storage.persist().then(setOn, () => {})}>Ask again</button></p>;
}

/** Hands the backup to the phone's share menu, where Google Drive asks for the account and the folder. */
function DriveBackup({ onNote }: { onNote: (t: string) => void }) {
  const [count, setCount] = useState(0);
  const [photos, setPhotos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<File | null>(null);
  useEffect(() => { allPhotos().then((l) => setCount(l.length), () => {}); }, []);
  if (import.meta.env.MODE === 'preview') return <p className="note">Backing up to Google Drive works in the installed app, not in this preview.</p>;
  if (!canShareFiles()) return <p className="small">This browser can't hand files to Google Drive. Save the backup file below, then upload it to Drive yourself.</p>;
  const send = async () => {
    setBusy(true);
    onNote('');
    try {
      const file = ready ?? await shareable(getState(), photos && count > 0);
      if (!file) throw new Error('too big');
      try {
        await navigator.share({ files: [file], title: file.name });
        noteBackup();
        setReady(null);
        onNote(`Handed over ${file.name}${photos && count ? ', with photos' : count ? ', without your photos' : ''}. Open Google Drive once to check that it arrived.`);
      } catch (e) {
        const name = e instanceof DOMException ? e.name : '';
        // Browsers open the menu only shortly after a tap. A big file can take longer to prepare.
        if (name === 'NotAllowedError' && !ready) { setReady(file); onNote('Your backup is ready. Tap the button once more to choose Google Drive.'); }
        else { setReady(null); onNote(name === 'AbortError' ? 'Nothing was sent.' : 'The phone could not share the file. Save the backup file instead, and upload it to Google Drive yourself.'); }
      }
    } catch { setReady(null); onNote('The backup could not be made. Save the backup file instead, and upload it to Google Drive yourself.'); }
    setBusy(false);
  };
  return (
    <div className="stack">
      {count > 0 && <label className="tick"><input type="checkbox" checked={photos} onChange={(e) => { setPhotos(e.target.checked); setReady(null); }} />Include {count} body photo{count === 1 ? '' : 's'}</label>}
      {count > 0 && !photos && <p className="small">Everyone who can open the Drive folder can open the file, so photos are left out unless you tick this.</p>}
      <button className="primary" disabled={busy} onClick={() => void send()}>{ready ? 'Choose Google Drive' : 'Back up to Google Drive'}</button>
      <p className="small">Your phone's share menu opens. Choose Drive, then your account and folder. The file holds your training and body measurements, and it is not locked with a password.</p>
    </div>
  );
}

export function BackupSection() {
  useStore();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const last = lastBackup();
  const save = async () => {
    setBusy(true);
    try {
      const { file, photos } = await fullBackup(getState());
      download(file, `${backupName(getState())}.json`);
      noteBackup();
      setNote(`Backup file created${photos ? ` with ${photos} photo${photos === 1 ? '' : 's'}. Anyone with that file can see them, so keep it private` : ''}. Check your downloads, and copy it off this phone.`);
    } catch { setNote('The backup could not be made. Try again, or use Copy backup, which leaves out the photos.'); }
    setBusy(false);
  };
  return (
    <section>
      <h2>Backup</h2>
      <p>Everything is stored on this phone only. A backup is the only way back if the phone is lost or the browser data is cleared.</p>
      <p><b>Last backup: {last ? days(Math.max(0, Math.floor((Date.now() - Date.parse(last)) / 86400000))) : 'none yet'}</b></p>
      <DriveBackup onNote={setNote} />
      <div className="actions gap">
        {import.meta.env.MODE !== 'preview' && <button disabled={busy} onClick={() => void save()}>Save backup file</button>}
        <button onClick={() => navigator.clipboard.writeText(JSON.stringify(getState())).then(() => setNote('Backup copied, without photos.'), () => setNote('Copying was blocked. Use the backup file instead.'))}>Copy backup</button>
      </div>
      {note && <p className="note backups" role="status">{note}</p>}
      <Protected />
      <details><summary>Restore a backup</summary><Restore /></details>
    </section>
  );
}
