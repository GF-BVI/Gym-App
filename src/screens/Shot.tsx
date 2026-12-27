import { useEffect, useState } from 'react';
import { readPicture } from '../logic/ocr';
import { nextRun } from '../logic/coach';
import { maxHeart } from '../logic/heart';
import { mergeShots, readShot, type Shot, type ShotKind } from '../logic/shot';
import { sessionType, typeOf } from '../logic/runtype';
import { update, useProfile, useStore } from '../logic/store';
import { fromTrack, readGpx, type RunFile } from '../logic/track';
import { uid } from '../logic/trainer';
import type { Run } from '../logic/types';
import { Band, Choice, ConfirmButton, fmtDate, fmtTime } from '../ui/kit';
import { handOver } from './Programs';
import { addRun, RunForm, type RunEntry } from './Run';
import { SportLog } from './Sport';

/** Takes the files that Android's share menu handed over, and removes them from storage. */
async function takeShared(): Promise<File[]> {
  try {
    const cache = await caches.open('shared-file');
    const files: File[] = [];
    for (const key of await cache.keys()) {
      const b = await (await cache.match(key))!.blob();
      await cache.delete(key);
      files.push(new File([b], 'shared', { type: b.type }));
    }
    return files;
  } catch { return []; }
}

/** Offers a higher maximum heart rate for the training zones. Never changes it alone. */
function MaxHint({ peak }: { peak: number }) {
  const me = useProfile();
  const max = maxHeart(me);
  if (!max || peak <= max.bpm) return null;
  return (
    <div className="note">
      <p>This workout reached <b>{peak} bpm</b>. That is above the maximum of {max.bpm} that your zones use{max.measured ? '' : ', which is an estimate from your age'}. Wrist readings can jump, so only use it if you were close to your limit.</p>
      <ConfirmButton className="" ask={`Tap again to use ${peak} bpm`} onConfirm={() => update((x) => ({ profiles: x.profiles.map((p) => (p.id === me.id ? { ...p, maxHr: peak } : p)) }))}>Use {peak} for my zones</ConfirmButton>
    </div>
  );
}

type Found = { picture: Shot } | { file: RunFile };
const KINDS: [ShotKind, string][] = [['run', 'Run'], ['tennis', 'Tennis'], ['padel', 'Padel'], ['golf', 'Golf']];
const PREVIEW = import.meta.env.MODE === 'preview';

/** Fills in a run or match from a Samsung Health screenshot or GPX file. */
export function ShotScreen() {
  const s = useStore();
  const me = useProfile();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [kind, setKind] = useState<ShotKind | ''>('');
  const [seen, setSeen] = useState<string[]>([]);
  const [vo2, setVo2] = useState(true);
  const [asPlan, setAsPlan] = useState(false);
  const [saved, setSaved] = useState(false);
  const [chosen, setChosen] = useState<File[]>([]);

  const open = async (files: File[]) => {
    setError(''); setFound(null); setKind(''); setSaved(false);
    if (!files.length) return;
    if (files.some((f) => f.size > 30e6)) return setError('That file is too big to be a screenshot or a single run.');
    if (files.some((f) => f.type === 'application/pdf' || f.type === 'application/json' || /\.(pdf|json)$/i.test(f.name))) return handOver(files);
    const pictures = files.filter((f) => f.type.startsWith('image/')).slice(0, 5);
    if (!pictures.length) {
      const run = readGpx(await files[0].text());
      if (!run) return setError('No route found in that file. Pick a GPX file or a screenshot.');
      setFound({ file: run }); setKind('run');
      return;
    }
    if (PREVIEW) return setError('Reading screenshots works in the installed app, not in this preview.');
    setChosen(pictures);
    setSeen(pictures.map((f) => URL.createObjectURL(f)));
    setBusy(0);
    try {
      const shots: Shot[] = [];
      for (const [i, f] of pictures.entries()) shots.push(...(await readPicture(f, (x) => setBusy((i + x) / pictures.length))).map((words) => readShot(words)));
      const picture = mergeShots(shots);
      setFound({ picture }); setKind(picture.kind ?? '');
      if (!picture.secs && !picture.km && !picture.hr) setError('I could not find workout numbers in this picture. Type them in below, or try a screenshot of the workout summary.');
    } catch {
      setError(navigator.onLine ? 'The picture could not be read. Try another screenshot.' : 'The first time, reading a screenshot needs internet to fetch the text reader. After that it works offline.');
    }
    setBusy(null);
  };
  useEffect(() => { void takeShared().then((f) => { if (f.length) void open(f); }); }, []);
  useEffect(() => () => { seen.forEach((u) => URL.revokeObjectURL(u)); }, [seen]);

  const from = found && ('file' in found ? found.file : found.picture);
  const same = from?.at && kind === 'run' && s.runs.find((r) => r.profileId === me.id && Math.abs(Date.parse(r.at) - Date.parse(from.at!)) < 120000);
  const picture = found && 'picture' in found ? found.picture : null;
  const twice = from?.at && kind && kind !== 'run' && s.courts.some((c) => c.profileId === me.id && c.sport === kind && Math.abs(Date.parse(c.at) - Date.parse(from.at!)) < 120000);
  const planned = !same && kind === 'run' ? nextRun(s, me.id) : null;

  const saveRun = (r: RunEntry) => {
    const extra: Partial<Run> = found && 'file' in found ? { ...fromTrack(found.file.parts, !!found.file.secs), from: 'file' } : {};
    if (picture) Object.assign(extra, picture.climb !== undefined && { climb: picture.climb }, picture.cadence && { cadence: picture.cadence }, picture.laps && { laps: picture.laps.map(({ n: _, ...l }) => l) });
    if (picture?.vo2 && vo2 && !s.tests.some((t) => t.profileId === me.id && t.kind === 'vo2max' && t.at === r.at && t.value === picture.vo2))
      update((x) => ({ tests: [...x.tests, { id: uid(), profileId: me.id, at: r.at, kind: 'vo2max', value: picture.vo2! }] }));
    if (same) {
      update((x) => ({ runs: x.runs.map((o) => (o.id === same.id ? { ...o, ...r, ...extra } : o)) }));
      location.hash = `#run-${same.id}`;
    } else addRun(me.id, r, { ...extra, ...(asPlan && planned ? { planSession: planned.id } : {}) });
  };
  return (
    <>
      <Band tone="run" title="Add from my watch" back="#run"><p>Use a Samsung Health screenshot or GPX file. It is read on this phone and sent nowhere.</p></Band>
      <main>
        <section>
          <div className="stack">
            <label className="button primary pick">Choose screenshots<input type="file" accept="image/*" multiple onChange={(e) => { void open([...e.target.files ?? []]); e.target.value = ''; }} /></label>
            <label className="button pick">Choose a GPX file<input type="file" onChange={(e) => { void open([...e.target.files ?? []]); e.target.value = ''; }} /></label>
          </div>
          {busy !== null && <p className="gap" role="status">Reading the picture, {Math.round(busy * 100)}%.</p>}
          {error && <p className="note gap" role="alert">{error}</p>}
          {seen.length > 0 && busy === null && !saved && <p className="small">Is this a training program? <button className="link" onClick={() => handOver(chosen)}>Read it as a program</button></p>}
          {saved && <p className="note gap" role="status">Saved to {me.name}'s log. You can see it under Progress.</p>}
        </section>
        {found && !saved && (
          <section>
            <h2>Check the numbers</h2>
            <p>Saving for <b>{me.name}</b>{s.profiles.length > 1 ? <>. <a href="#today">Switch person</a></> : null}. {picture ? 'Compare them with the picture. Reading can go wrong, and empty fields were not found.' : from?.secs ? 'These come from the file.' : 'This file has no times, so type in how long you ran.'}</p>
            {same && <p className="note">You already have this run ({same.km ? `${same.km} km, ` : ''}{fmtTime(same.secs)}, {fmtDate(same.at)}). Saving adds the new details to it, so it won't count twice.</p>}
            {twice && <p className="note">You already logged this one. Saving adds it a second time.</p>}
            {picture && <details><summary>Show the screenshot</summary>{seen.map((u) => <img key={u} className="shot" src={u} alt="The screenshot you chose" />)}</details>}
            {from?.peakHr && <MaxHint peak={from.peakHr} />}
            {picture && !kind && <p className="note">I couldn't tell which sport this was. Pick it below to go on.</p>}
            {picture && <Choice label="What was it?" value={kind} onChange={setKind} options={KINDS as [ShotKind | '', string][]} />}
            {kind === 'run' && picture && (picture.laps || picture.climb !== undefined || picture.cadence) && <p>Also found: {[picture.laps && `${picture.laps.length} lap${picture.laps.length === 1 ? '' : 's'}`, picture.climb !== undefined && `${picture.climb} m climbed`, picture.cadence && `${picture.cadence} steps a minute`].filter(Boolean).join(', ')}.</p>}
            {kind === 'run' && picture?.vo2 && <label className="tick"><input type="checkbox" checked={vo2} onChange={(e) => setVo2(e.target.checked)} /><span>Add VO2 max {picture.vo2} to my tests, as my watch's estimate</span></label>}
            {planned && !planned.test && <label className="tick"><input type="checkbox" checked={asPlan} onChange={(e) => setAsPlan(e.target.checked)} /><span>This was my next plan run: {planned.title}</span></label>}
            {kind === 'run' && <RunForm key={asPlan ? 'plan' : 'own'} from={same ? { ...same, ...from, type: typeOf(same) } : { ...from, type: asPlan && planned ? sessionType(planned) : from && 'laps' in from && from.laps && from.laps.length > 3 ? 'lap' : 'long' }} action={same ? 'Add to this run' : 'Save run'} onSave={saveRun} />}
            {kind && kind !== 'run' && picture && <SportLog key={kind} sport={kind} from={{ at: picture.at, mins: picture.secs ? Math.round(picture.secs / 60) : undefined, hr: picture.hr, peakHr: picture.peakHr, steps: picture.steps }} onSaved={() => setSaved(true)} />}
          </section>
        )}
        {!found && (
          <section>
            <h2>How to do it</h2>
            <ol className="cues">
              <li>Open the workout in Samsung Health and take a screenshot of the summary. If the numbers don't fit on one, take two and choose both.</li>
              <li>Tap Share on the screenshot and pick Gym App. If it isn't in the list, open this screen and choose the picture.</li>
              <li>Check the numbers and save.</li>
            </ol>
            <p>A screenshot has no route in it, so it can't fill the map. For that, open the run in Samsung Health, tap the three dots and look for "Export as GPX file". Some people report that this option is missing for runs.</p>
          </section>
        )}
      </main>
    </>
  );
}
