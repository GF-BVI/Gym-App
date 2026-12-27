import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { Cite } from '../ui/Scale';
import { FTP_TEST, GCN, RIDE_LEVELS, workoutById, WORKOUTS, type Workout } from '../data/rides';
import { CHANNELS } from '../data/videos';
import { ownRidePlan, saveFtp, sessionFor, startPlan } from '../logic/rideplan';
import { heartRange } from '../logic/heart';
import type { Profile } from '../logic/types';
import { VideoLink } from '../ui/Video';
import { totalSecs, type Step } from '../data/running';
import { daysAgo, FTP_DAYS, nextRide, testFits } from '../logic/coach';
import { bodyNow } from '../logic/goals';
import { BIKE_LEVELS, currentFtp, effortFor, effortWatts, effortWords, EFFORT_POWER, ftpFrom20, levelFor, zones } from '../logic/power';
import { didSaveFail, update, useProfile, useStore } from '../logic/store';
import { uid } from '../logic/trainer';
import { Band, Choice, ConfirmButton, EffortField, fmtDate, fmtTime, NumField } from '../ui/kit';
import { endOf, settle } from '../logic/timers';
import { Player } from '../ui/Player';
import { Discard, useTaper } from './Run';

const lower = (name: string) => name.toLowerCase().replace('gcn', 'GCN');

/** The workout drawn as its power profile. */
function Shape({ w }: { w: Workout }) {
  return <span className="shape" aria-hidden="true">{w.steps.map((s, i) => <i key={i} className={s.kind} style={{ flexGrow: s.secs, height: `${Math.min(100, (s.ftp ?? 1.05) * 62)}%` }} />)}</span>;
}

const RPM = 85;

/** Heart rate range for a target, only for the zones that have one. */
function heartFor(me: Profile, share: number) {
  const zone = share >= 0.56 && share <= 0.75 ? 'z2' : share >= 0.76 && share <= 0.9 ? 'z3' : share >= 1.06 && share <= 1.2 ? 'vo2' : null;
  return zone && heartRange(me, zone);
}

/** What each effort out of 10 means, in watts once there is a power test. */
function EffortTable({ ftp }: { ftp?: number }) {
  const rows = ftp ? effortWatts(ftp) : EFFORT_POWER.map((e) => ({ ...e, watts: '' }));
  return (
    <>
      <table className="effort"><thead><tr><th>Effort</th><th>Feels like</th>{ftp && <th>Your watts</th>}</tr></thead><tbody>{rows.map((e) => <tr key={e.to}><td>{effortWords(e.effort)}</td><td>{e.feel}</td>{ftp && <td>{e.watts}</td>}</tr>)}</tbody></table>
      <p className="small">{ftp ? 'The watts are our own calculation from your FTP. ' : 'After a power test, your watts appear beside each effort. '}The link between effort and power follows <Cite s={SOURCES.rpePower} /> and <Cite s={SOURCES.rpeKey} />. The descriptions are our own.</p>
    </>
  );
}

/** The cycling plan: by effort first, by watts after a power test. */
function RidePlanView() {
  const s = useStore();
  const me = useProfile();
  const ftp = currentFtp(s, me.id);
  const mine = ownRidePlan(s, me.id);
  const [rides, setRides] = useState<2 | 3>(2);
  const begin = (n: 2 | 3) => update((x) => startPlan(x, me.id, n));
  if (!mine)
    return (
      <section>
        <h2>Cycling plan</h2>
        <p>{ftp ? 'Eight weeks built on your power test, with a target in watts for every ride.' : 'Start with four weeks by effort and heart rate. Your power test comes at the end, and your plan with watt targets is built from it.'} One hard ride a week at most, so it fits beside strength and matches.</p>
        <div className="gap"><Choice label="Rides a week" value={rides} onChange={setRides} options={[[2, '2 rides'], [3, '3 rides']]} /></div>
        <button className="primary" onClick={() => begin(rides)}>Build my cycling plan</button>
      </section>
    );
  const { own, plan, sessions, done, next } = mine;
  const weeks = Array.from({ length: plan.weeks }, (_, i) => i + 1);
  const patch = (n: 2 | 3) => update((x) => ({ ridePlans: { ...x.ridePlans, [me.id]: { ...own, rides: n } } }));
  return (
    <section>
      <h2>{plan.name}{own.round > 1 ? `, round ${own.round}` : ''}</h2>
      <p>{plan.about}</p>
      {!next && <p className="note">You finished this plan. Well done. Start it again whenever you like.</p>}
      {weeks.map((w) => {
        const list = sessions.filter((x) => x.week === w);
        const count = list.filter((x) => done.has(x.id)).length;
        return (
          <details key={w} open={next?.week === w}>
            <summary>Week {w}{count === list.length ? ', done' : count ? `, ${count} of ${list.length} done` : ''}</summary>
            {list.map((x) => {
              const ride = workoutById(x.workoutId)!;
              const work = ride.steps.find((y) => y.kind === 'work' && y.ftp);
              const aim = x.workoutId === FTP_TEST.id ? '' : !work ? 'effort in the video' : ftp ? `${Math.round(ftp.watts * work.ftp!)} W` : `effort ${effortWords(effortFor(work.ftp!).effort)}`;
              return <p className="row" key={x.id}><span>{x.week === next?.week && !done.has(x.id) ? <a href={`#timer-ride-${x.workoutId}`}>{ride.name}</a> : ride.name} <small>{Math.round(totalSecs(ride.steps) / 60)} min{aim && `, ${aim}`}</small></span><small>{done.has(x.id) ? 'Done' : x.hard ? 'Hard' : 'Easy'}</small></p>;
            })}
          </details>
        );
      })}
      <div className="gap"><Choice label="Rides a week" value={own.rides} onChange={patch} options={[[2, '2 rides'], [3, '3 rides']]} /></div>
      <div className="actions">
        <ConfirmButton ask="Tap again to start at week 1" onConfirm={() => begin(own.rides)}>Start again</ConfirmButton>
        <ConfirmButton ask="Tap again to stop the plan" onConfirm={() => update((x) => { const { [me.id]: _, ...ridePlans } = x.ridePlans; return { ridePlans }; })}>Stop this plan</ConfirmButton>
      </div>
      <p className="small">This is our own plan, not one from GCN, and it has not been tested in a study. On the day before a match, your trainer swaps the hard ride for an easy one. Your logged rides always stay.</p>
    </section>
  );
}

/** Rides on the GCN channel. */
function GcnRides() {
  const s = useStore();
  const me = useProfile();
  const ftp = currentFtp(s, me.id);
  const [level, setLevel] = useState<0 | 1 | 2 | 3>(0);
  return (
    <section>
      <h2>Ride with GCN</h2>
      <p>Indoor rides from the Global Cycling Network on YouTube. Follow the video, then log your watts here.</p>
      <div className="gap"><Choice label="Difficulty" value={level} onChange={setLevel} options={[[0, 'All'], [1, 'Easy'], [2, 'Medium'], [3, 'Hard']]} /></div>
      <nav className="list" aria-label="GCN rides">
        {GCN.filter((w) => !level || w.level === level).map((w) => <a key={w.id} href={`#timer-ride-${w.id}`}><b>{w.name}</b><span>{Math.round(w.video.secs! / 60)} min, {RIDE_LEVELS[w.level].toLowerCase()}</span></a>)}
      </nav>
      <p className="small gap">The names, descriptions and difficulty are our own reading of the titles. GCN rates its rides by effort, not by watts.</p>
      <details className="gap"><summary>What effort 1 to 10 means{ftp ? ' in your watts' : ''}</summary><EffortTable ftp={ftp?.watts} /></details>
    </section>
  );
}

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
      <Band tone="ride" title={ftp ? `${ftp.watts} watts` : 'Ride by effort'}>
        {ftp
          ? <p>Your FTP, set {fmtDate(ftp.at)}{weight ? `. That's ${(ftp.watts / weight).toFixed(2)} watts per kg` : ''}. Next up: {lower(next.name)}.</p>
          : <p>You don't need a power test to start. Go by effort{heartFor(me, 0.65) ? ' and heart rate' : ''}, and write down the watts your bike shows. Next up: {lower(next.name)}.</p>}
        <a className="button light" href={`#timer-ride-${next.id}`}>Start {lower(next.name)}</a>
      </Band>
      <main>
        {!ftp && next.id !== FTP_TEST.id && testFits(s, me.id) && <p className="note">You have {rides.length} rides behind you, and today suits a hard effort. <a href={`#timer-ride-${FTP_TEST.id}`}>Take the power test</a> whenever you want targets in watts.</p>}
        {!ftp && !heartFor(me, 0.65) && <p className="note">Add your birth year or your highest heart rate to <a href="#profiles">your profile</a> to see heart rate ranges too.</p>}
        {old && <p className="note">Your power test is more than eight weeks old, so these targets may be off. Take the 20-minute test again when you feel fresh.</p>}
        <RidePlanView />
        <GcnRides />
        <section>
          <h2>Workouts with our timer</h2>
          <div className="rides">
            {[...WORKOUTS, FTP_TEST].map((w) => {
              const work = w.steps.find((x) => x.kind === 'work' && x.ftp && w.id !== FTP_TEST.id);
              return (
                <a key={w.id} href={`#timer-ride-${w.id}`}>
                  <Shape w={w} />
                  <b>{w.name}</b>
                  <small>{Math.round(totalSecs(w.steps) / 60)} min{work ? ftp ? `, ${Math.round(ftp.watts * work.ftp!)} W target` : `, effort ${effortWords(effortFor(work.ftp!).effort)} out of 10` : ''}</small>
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
          <form className="inline" onSubmit={(e) => { e.preventDefault(); if (!own) return; update((x) => saveFtp(x, me.id, { id: uid(), at: new Date().toISOString(), watts: Math.round(own) })); setOwn(undefined); }}>
            <NumField whole label="FTP" unit="W" max={600} value={own} onChange={setOwn} /><button disabled={!own}>Save</button>
          </form>
          <p className="small gap">Every new result updates the watts in your plan. Your place in the plan and your logged rides stay.</p>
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
  return workoutById(id)?.video ? <VideoRide id={id} /> : <TimedRide id={id} />;
}

/** A ride on YouTube, logged by hand afterwards. */
function VideoRide({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  const w = workoutById(id)!;
  const ftp = currentFtp(s, me.id);
  const [mins, setMins] = useState<number | undefined>(Math.round(w.video!.secs! / 60));
  const [avg, setAvg] = useState<number>();
  const [peak, setPeak] = useState<number>();
  const [effort, setEffort] = useState<number>();
  const [hr, setHr] = useState<number>();
  const save = () => {
    update((x) => ({ rides: [...x.rides, { id: uid(), profileId: me.id, at: new Date().toISOString(), workoutId: id, secs: mins! * 60, avgWatts: avg, peakWatts: peak, effort, hr, planSession: sessionFor(x, me.id, id) }] }));
    if (!didSaveFail()) location.hash = '#ride';
  };
  return (
    <>
      <Band tone="ride" title={w.name} back="#ride"><p>{w.purpose} From {CHANNELS[w.video!.by].name}.</p></Band>
      <main>
        <VideoLink video={w.video!} />
        <p>Put the video on a screen near your bike. GCN asks for an effort from 1 to 10. Use the table to set your resistance.</p>
        <EffortTable ftp={ftp?.watts} />
        <p className="small">GCN says its workouts go by perceived effort, from 1 to 10: <Cite s={SOURCES.gcnEffort} />. Some older videos use a shorter scale, so go by the words there.</p>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (mins) save(); }}>
          <h2>Log it afterwards</h2>
          <div className="two">
            <NumField whole label="Time" unit="min" max={300} value={mins} onChange={setMins} />
            <NumField whole label="Average watts, whole ride" unit="W" max={1500} value={avg} onChange={setAvg} />
            <NumField whole label="Highest watts (optional)" unit="W" max={2500} value={peak} onChange={setPeak} />
            <NumField whole label="Average heart rate" unit="bpm" max={230} value={hr} onChange={setHr} />
          </div>
          <EffortField label="Effort" value={effort} onChange={setEffort} />
          <button className="primary" disabled={!mins}>Save ride</button>
        </form>
      </main>
    </>
  );
}

function TimedRide({ id }: { id: string }) {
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
if (!ftp) {
      const e = effortFor(st.ftp);
      const beats = heartFor(me, st.ftp);
      return <p className="target"><b>Effort {effortWords(e.effort)} of 10</b><small>{e.feel}{beats ? `. Heart rate about ${beats[0]} to ${beats[1]}` : ''}</small></p>;
    }
    const goal = Math.round(ftp.watts * st.ftp);
    const lvl = levelFor(s.levels, goal, RPM);
    return <p className="target"><b>{goal} W</b><small>{lvl ? `About level ${lvl} at ${RPM} rpm` : `Adjust the resistance at around ${RPM} rpm`}</small></p>;
  };

  if (secs === null) return <Player tone="ride" key={timer} id={timer} steps={t.steps} intro={t.intro} target={target} exit="#ride" onDone={setSecs} />;
  const save = () => {
    const at = kept?.at ?? new Date().toISOString();
    update((x) => {
      // A test without a result isn't done yet.
      const planSession = test && !avg ? undefined : sessionFor(x, me.id, id);
      const rides = [...x.rides, { id: uid(), profileId: me.id, at, workoutId: id, secs, avgWatts: avg, peakWatts: peak, effort, hr, planSession }];
      return { rides, ...(test && avg ? saveFtp(x, me.id, { id: uid(), at, watts: ftpFrom20(avg) }, planSession) : {}) };
    });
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
          {test && avg ? <p>Your new FTP will be <b>{ftpFrom20(avg)} W</b> (95% of {avg}, a common estimate). Your cycling plan gets its watts from it. Source: <Cite s={SOURCES.power} /></p> : null}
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
