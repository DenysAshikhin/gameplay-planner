"use client";

import { memo, useEffect, useState } from "react";
import { useTimer } from "react-timer-hook";
import { useAudioPlayer } from "react-use-audio-player";
import useLocalStorage from "use-local-storage";
import { useHydrated } from "@util/useHydrated";

/**
 * Provides a configurable countdown timer with audible and notification
 * alerts, allowing the user to adjust duration fields and restart or pause the
 * timer as needed.
 *
 * @param {{ duration: { days: number, hours: number, minutes: number, seconds: number }, setDuration: (updater) => void }} param0 - Active timer state and updater.
 * @returns {JSX.Element} Interactive timer controls and countdown display.
 */
const Timer = ({ duration, setDuration }) => {
  // Server snapshot keeps the hydration render unchecked; the stored value applies right after.
  const hydrated = useHydrated();
  const [loopAlarmClient, setLoopAlarm] = useLocalStorage("loopAlarm", false);
  const loopAlarm = hydrated ? loopAlarmClient : false;

  const [initialStart, setInitialStart] = useState(true);
  const [finished, setFinished] = useState(false);

  let timeIncrease =
    (duration.days * 3600 * 24 +
      duration.hours * 3600 +
      duration.minutes * 60 +
      duration.seconds) *
    1000;
  let time = new Date();
  time = new Date(time.getTime() + timeIncrease);
  //

  const { play, loopOn, loopOff, isLooping } = useAudioPlayer("/sounds/alarm.mp3", { autoplay: false });

  // The player follows the setting; it is a no-op until the audio has loaded.
  useEffect(() => {
    if (loopAlarm === isLooping) return;
    if (loopAlarm) loopOn();
    else loopOff();
  }, [loopAlarm, isLooping, loopOn, loopOff]);

  const {
    totalSeconds,
    seconds,
    minutes,
    hours,
    days,
    isRunning,
    start,
    pause,
    resume,
    restart,
  } = useTimer({
    expiryTimestamp: time,
    onExpire: () => {
      if (initialStart) return;
      console.warn("Timer Finished");
      setFinished(true);
      play();

      if (Notification.permission === 'granted') {
        new Notification("FAPI Timer Finished");
      }
    },
  });

  return (
    <div>
      {/* Timer inputs */}
      <div style={{ display: "flex", justifyContent: "center" }}>
        {/* days */}
        <div style={{ display: "flex" }}>
          <input
            aria-label='Specify how many days to run for'
            type="number"
            className="prepNumber importantText"
            value={duration.days}
            style={{
              width: "33px", backgroundColor: '#1b1b1b',
              borderRadius: '4px',
            }}
            onChange={(e) => {
              try {
                let x = Number(e.target.value);
                x = Math.floor(x);
                if (x < 0 || x > 99) {
                  return;
                }
                setDuration((prev) => { return { ...prev, days: x } });
              } catch (err) {
                console.log(err);
              }
            }}
            placeholder={duration.days + ""}
            min="0"
            max="99"
          />
          <div>d :</div>
        </div>
        {/* hours */}
        <div style={{ display: "flex", margin: "0 3px 0 6px" }}>
          <input
            aria-label='Specify how many hours to run for'
            type="number"
            className="prepNumber importantText"
            value={duration.hours}
            style={{
              width: "33px", backgroundColor: '#1b1b1b',
              borderRadius: '4px',
            }}
            onChange={(e) => {
              try {
                let x = Number(e.target.value);
                x = Math.floor(x);
                if (x < 0 || x > 99) {
                  return;
                }
                setDuration((prev) => { return { ...prev, hours: x } });
              } catch (err) {
                console.log(err);
              }
            }}
            placeholder={duration.hours + ""}
            min="0"
            max="99"
          />
          <div>h :</div>
        </div>
        {/* minutes */}
        <div style={{ display: "flex", marginLeft: "3px" }}>
          <input
            aria-label='Specify how many minutes to run for'
            type="number"
            className="prepNumber importantText"
            value={duration.minutes}
            style={{
              width: "33px", backgroundColor: '#1b1b1b',
              borderRadius: '4px',
            }}
            onChange={(e) => {
              try {
                let x = Number(e.target.value);
                x = Math.floor(x);
                if (x < 0 || x > 99) {
                  return;
                }
                setDuration((prev) => { return { ...prev, minutes: x } });
              } catch (err) {
                console.log(err);
              }
            }}
            placeholder={duration.minutes + ""}
            min="0"
            max="99"
          />
          <div>{`m :`}</div>
        </div>
        {/* seconds */}
        <div style={{ display: "flex", margin: "0 0 0 6px" }}>
          <input
            aria-label='Specify how many seconds to run for'
            type="number"
            className="prepNumber importantText"
            value={duration.seconds}
            style={{
              width: "33px", backgroundColor: '#1b1b1b',
              borderRadius: '4px',
            }}
            onChange={(e) => {
              try {
                let x = Number(e.target.value);
                x = Math.floor(x);
                if (x < 0 || x > 99) {
                  return;
                }
                setDuration((prev) => { return { ...prev, seconds: x } });
              } catch (err) {
                console.log(err);
              }
            }}
            placeholder={duration.seconds + ""}
            min="0"
            max="99"
          />
          <div>s</div>
        </div>
      </div>

      {/* Timer controls */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          marginTop: "6px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginRight: "6px",
          }}
        >
          <div>Loop Alarm</div>
          <input
            aria-label='Specify if the alarm should loop'
            type="checkbox"
            checked={loopAlarm}
            onChange={(e) => setLoopAlarm(e.target.checked)}
          />
        </div>
        {/* start */}
        <button
          onClick={(e) => {
            // We have to request Notification permission in response to a user gesture
            if (Notification.permission === "default") {
              // only requests if they haven't already granted/denied permission
              void Notification.requestPermission(); // doesn't matter if the user grants or not
            }

            if (finished) {
              let time = new Date();
              time = new Date(time.getTime() + timeIncrease);
              restart(time);
              setFinished(false);
            } else if (initialStart) {
              let time = new Date();
              time = new Date(time.getTime() + timeIncrease);
              setInitialStart(false);
              restart(time);
            }
            // start(e);

            // if (isRunning) {
            // restart(time);
            // }
            // else {
            else if (!isRunning) {
              (resume as any)(e);
            }
            // }
          }}
        >
          Start
        </button>
        {/* Pause */}
        <button style={{ margin: "0 6px" }} onClick={pause}>
          Pause
        </button>
        {/* <button onClick={resume}>Resume</button> */}
        <button
          onClick={() => {
            // We have to request Notification permission in response to a user gesture
            if (Notification.permission === "default") {
              // only requests if they haven't already granted/denied permission
              void Notification.requestPermission(); // doesn't matter if the user grants or not
            }

            // Restarts to 5 minutes timer
            // const time = new Date();
            // time.setSeconds(time.getSeconds() + 300);
            let time = new Date();
            time = new Date(time.getTime() + timeIncrease);
            restart(time);
          }}
        >
          Restart
        </button>
      </div>

      <div
        style={{
          fontSize: "20px",
          display: "flex",
          margin: "6px 0 0 0",
          justifyContent: "center",
        }}
      >
        <div>
          <span>{days + "d"}</span>
        </div>
        :
        <div>
          <span>{hours + "h"}</span>
        </div>
        :
        <div>
          <span>{minutes + "m"}</span>
        </div>
        :
        <div>
          <span>{seconds + "s"}</span>
        </div>
      </div>
    </div>
  );
};

export default memo(Timer, function (old, curr) {
  return old.duration == curr.duration; //rerender on new Duration
});
