import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { Cite } from '../ui/Scale';
import { FTP_TEST, workoutById, WORKOUTS, type Workout } from '../data/rides';
import { totalSecs, type Step } from '../data/running';
import { daysAgo, FTP_DAYS, nextRide } from '../logic/coach';
import { bodyNow } from '../logic/goals';
import { BIKE_LEVELS, currentFtp, ftpFrom20, levelFor, zones } from '../logic/power';
import { didSaveFail, update, useProfile, useStore } from '../logic/store';
import { uid } from '../logic/trainer';
import { Band, ConfirmButton, EffortField, fmtDate, fmtTime, NumField } from '../ui/kit';
import { endOf, settle } from '../logic/timers';
import { Player } from '../ui/Player';
import { Discard, useTaper } from './Run';

/** The workout drawn as its power profile. */
function Shape({ w }: { w: Workout }) {
  return <span className="shape" aria-hidden="true">{w.steps.map((s, i) => <i key={i} className={s.kind} style={{ flexGrow: s.secs, height: `${Math.min(100, (s.ftp ?? 1.05) * 62)}%` }} />)}</span>;
}

const RPM = 85;

export function RideScreen() {
  const s = useStore();
  const me = useProfile();
  const ftp = currentFtp(s, me.id);
  const weight = bodyNow(s, me.id).weight;
  const next = nextRide(s, me.id);
  const old = ftp && daysAgo(ftp.at) > FTP_DAYS;
  const rides = s.rides.filter((r) => r.profileId === me.id).sort((a, b) => b.at.localeCompare(a.at));
  const [own, setOwn] = useState<number>();
  const [level, setLevel] = useState<number>();
  const [rpm, setRpm] = useState<number>();
  const [watts, setWatts] = useState<number>();
  const readings = [...s.levels].sort((a, b) => a.level - b.level || a.rpm - b.rpm);
  return (
    <>
      <Band tone="ride" title={ftp ? `${ftp.watts} watts` : 'Find your watts'}>
        {ftp
          ? <p>Your FTP, set {fmtDate(ftp.at)}{weight ? `. That's ${(ftp.watts / weight).toFixed(2)} watts per kg` : ''}. Next up: {next.name.toLowerCase()}.</p>
          : <p>{next.id === FTP_TEST.id ? 'Start with the power test.' : me.noWatts ? 'Ride by effort.' : 'An easy ride suits you today. Take the power test when you feel fresh.'} {me.noWatts ? 'The rides tell you how hard each part should feel.' : <>It sets the watt targets for every ride on your Reebok GSB One.</>}</p>}
        <a className="button light" href={`#timer-ride-${next.id}`}>Start {next.name.toLowerCase()}</a>
      </Band>
      <main>
        {!ftp && <p><button className="link left" aria-pressed={!!me.noWatts} onClick={() => update((x) => ({ profiles: x.profiles.map((p) => (p.id === me.id ? { ...p, noWatts: !p.noWatts } : p)) }))}>{me.noWatts ? 'My bike does show watts' : "My bike doesn't show watts"}</button></p>}
        {old && <p className="note">Your power test is more than eight weeks old, so these targets may be off. Take the 20-minute test again when you feel fresh.</p>}
        <section>
          <h2>Workouts</h2>
          <div className="rides">
            {[...WORKOUTS, FTP_TEST].map((w) => {
              const work = w.steps.find((x) => x.kind === 'work' && x.ftp && w.id !== FTP_TEST.id);
              return (
                <a key={w.id} href={`#timer-ride-${w.id}`}>
                  <Shape w={w} />
                  <b>{w.name}</b>
                  <small>{Math.round(totalSecs(w.steps) / 60)} min{ftp && work ? `, ${Math.round(ftp.watts * work.ftp!)} W target` : ''}</small>
                  <span>{w.purpose}</span>
                </a>
              );
            })}
          </div>
        </section>
        {ftp && (
          <section>
            <h2>Your power zones</h2>
            <table><thead><tr><th>Zone</th><th>Watts</th></tr></thead><tbody>{zones(ftp.watts).map((z) => <tr key={z.name}><td>{z.name}</td><td>{z.to ? `${z.from} to ${z.to}` : `${z.from} and up`}</td></tr>)}</tbody></table>
            <p className="small">Zones are set as a share of your FTP. After the power test, your FTP is taken as 95% of your 20-minute average. Both are common estimates, not exact limits: one coach reports that the 95% rule fits only about 50 to 60% of people. Zones here follow the power system, which differs from heart rate zones. <a href="#zones">How the zones work</a>. Sources: <Cite s={SOURCES.power} />, <Cite s={SOURCES.ftpLimits} /></p>
          </section>
        )}
        <section>
          <h2>Know your FTP already?</h2>
          <form className="inline" onSubmit={(e) => { e.preventDefault(); if (!own) return; update((x) => ({ ftps: [...x.ftps, { id: uid(), profileId: me.id, at: new Date().toISOString(), watts: Math.round(own) }] })); setOwn(undefined); }}>
            <NumField whole label="FTP" unit="W" max={600} value={own} onChange={setOwn} /><button disabled={!own}>Save</button>
          </form>
        </section>
        <section>
          <h2>Teach the app your bike</h2>
          <p>Note the watts your console shows at a few of the {BIKE_LEVELS} resistance levels, pedalling at about {RPM} rpm. The app then suggests a level for each target. Four or five readings from light to heavy are enough.</p>
          {readings.length > 0 && (
            <table>
              <thead><tr><th>Level</th><th>RPM</th><th>Watts</th><th><span className="sr">Delete</span></th></tr></thead>
              <tbody>{readings.map((r, i) => <tr key={i}><td>{r.level}</td><td>{r.rpm}</td><td>{r.watts}</td><td><ConfirmButton ask="Sure?" onConfirm={() => update((x) => ({ levels: x.levels.filter((o) => o !== r) }))}>Delete</ConfirmButton></td></tr>)}</tbody>
            </table>
          )}
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!level || !rpm || !watts) return; update((x) => ({ levels: [...x.levels, { level, rpm, watts }] })); setLevel(undefined); setWatts(undefined); }}>
            <div className="three">
              <NumField whole label="Level" max={BIKE_LEVELS} value={level} onChange={setLevel} />
              <NumField whole label="RPM" max={200} value={rpm} onChange={setRpm} />
              <NumField whole label="Watts" max={1500} value={watts} onChange={setWatts} />
            </div>
            <button disabled={!level || !rpm || !watts}>Add reading</button>
          </form>
        </section>
        {rides.length > 0 && <section><h2>Recent rides</h2>{rides.slice(0, 5).map((r) => <p className="row" key={r.id}><span>{workoutById(r.workoutId)?.name ?? 'Ride'}{r.avgWatts ? <b> {r.avgWatts} W</b> : ''} <small>{fmtTime(r.secs)}</small></span><small>{fmtDate(r.at)} <a href={`#ridden-${r.id}`}>Change</a></small></p>)}</section>}
      </main>
    </>
  );
}

export function RideTimer({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  const w = workoutById(id);
  const ftp = currentFtp(s, me.id);
  const t = useTaper(`${me.id}-ride-${id}`, w?.steps ?? [], id.startsWith('long-'));
  const timer = t.id;
  const [kept] = useState(() => endOf(timer));
  const [secs, setSecs] = useState<number | null>(kept?.secs ?? null);
  const [avg, setAvg] = useState<number>();
  const [peak, setPeak] = useState<number>();
  const [effort, setEffort] = useState<number>();
  const [hr, setHr] = useState<number>();
  if (!w) return <RideScreen />;
  const test = w.id === FTP_TEST.id;

  const target = (st: Step) => {
    if (st.test) return <p className="target"><small>The highest watts you can hold evenly for 20 minutes. Start a little easier than you think.</small></p>;
    if (!st.ftp) return null;
    if (!ftp) return <p className="target"><small>{st.ftp < 0.6 ? 'Light effort, easy to talk' : st.ftp < 0.8 ? 'Moderate effort, talking in sentences' : st.ftp <= 1 ? 'Hard effort, only short phrases' : 'Very hard effort'}</small></p>;
    const goal = Math.round(ftp.watts * st.ftp);
    const lvl = levelFor(s.levels, goal, RPM);
    return <p className="target"><b>{goal} W</b><small>{lvl ? `About level ${lvl} at ${RPM} rpm` : `Adjust the resistance at around ${RPM} rpm`}</small></p>;
  };

  if (secs === null) return <Player tone="ride" key={timer} id={timer} steps={t.steps} intro={t.intro} target={target} exit="#ride" onDone={setSecs} />;
  const save = () => {
    const at = kept?.at ?? new Date().toISOString();
    update((x) => ({
      rides: [...x.rides, { id: uid(), profileId: me.id, at, workoutId: id, secs, avgWatts: avg, peakWatts: peak, effort, hr }],
      ftps: test && avg ? [...x.ftps, { id: uid(), profileId: me.id, at, watts: ftpFrom20(avg) }] : x.ftps,
    }));
    if (!didSaveFail()) settle(timer);
    location.hash = '#ride';
  };
  return (
    <>
      <Band tone="ride" title="Ride done"><p>{w.name}, {fmtTime(secs)}.</p></Band>
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <h2>What did you achieve?</h2>
          <NumField whole label={test ? 'Average watts over the 20 minutes' : 'Average watts in the main part'} unit="W" max={1500} value={avg} onChange={setAvg} />
          {test && avg ? <p>Your new FTP will be <b>{ftpFrom20(avg)} W</b> (95% of {avg}, a common estimate). Source: <Cite s={SOURCES.power} /></p> : null}
          {test && !avg && <p className="note">Without this number your FTP can't be set. Only enter it if you rode the full 20 minutes.</p>}
          <NumField whole label="Highest watts you saw (optional)" unit="W" max={2500} value={peak} onChange={setPeak} />
          <div className="two">
            <EffortField label="Effort" value={effort} onChange={setEffort} />
            <NumField whole label="Average heart rate" unit="bpm" max={230} value={hr} onChange={setHr} />
          </div>
          <button className="primary">Save ride</button>
        </form>
        <Discard id={timer} to="#ride" what="ride" />
      </main>
    </>
  );
}
