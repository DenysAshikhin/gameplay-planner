"use client"

import { isMobile } from 'mobile-device-detect';
import { useState, useEffect, useMemo, } from 'react';
import { useHydrated } from '@util/useHydrated';
import ReactGA from "react-ga4";
ReactGA.initialize([{
    trackingId: "G-GGLPK02VH8",
}]);

import CardFocus from './card_focus';
import ExpeditionFocus from './expedition_focus';
import './zone.css';
import infoIcon from '@images/icons/info_thick.svg';
import MouseOverPopover from "../util/Tooltip";
import DefaultSave from '../util/tempSave.json';
import useLocalStorage from "use-local-storage";
import mathHelper from '../util/math';
import Image from 'next/image';

import RefreshIcon from '@images/icons/refresh_lightgray.svg';
import { zone_priority, zone_ratios, zone_data, calc_max_hp, calc_total_hp } from './zone_lists';
import { petNames, BonusMap } from '../util/itemMapping';


/**
 * TimeToClear provides the core implementation for the TimeToClear routine used in this module.
 *
 * @returns {*} Computed value or rendered markup produced by TimeToClear.
 */
const TimeToClear = function ({
    zoneToClear,
    setSelectedZone,
    setManualTargetWave,
    targetWave,
    setTargetWave,
    hasLocked,
    outerCurrentZones,
    data,
    setTeamToRun
}) {

    return (
        <>
            <div className='importantText'
                style={{
                    display: 'flex',
                    // alignSelf: 'flex-start',
                    alignItems: 'center',
                    justifyContent: 'center',
                    // margin: '6px 12px 0',
                    border: '1px solid white',
                    borderRadius: '12px',
                    width: '630px',
                    fontSize: '24px',
                    fontWeight: 'bold',
                    backgroundColor: 'rgba(255,255,255, 0.07)',
                    position: 'relative'
                }}
            >
                <div>
                    {`Time To Clear`}
                </div>
                {zoneToClear && (
                    <div style={{
                        position: 'absolute',
                        right: '6px',
                        bottom: '3.5px'
                    }}>
                        <select
                            className='importantText'
                            aria-label='Select which zone to run to use'
                            style={{ maxWidth: '144px', marginLeft: '12px', backgroundColor: '#171717', borderRadius: '4px' }}
                            onChange={
                                (selected_mode) => {
                                    setSelectedZone(Number(selected_mode.target.value));
                                    setTargetWave(-1);
                                }
                            }
                            defaultValue={-1}
                        >
                            {hasLocked && (
                                <option value={-1} key={-1}>
                                    {`Next Unlock`}
                                </option>
                            )}
                            {outerCurrentZones.map((cur_zone, index) => {
                                return (
                                    <option value={cur_zone.ID} key={cur_zone.ID}>
                                        {`${cur_zone.label}`}
                                    </option>
                                )
                            })}
                        </select>
                    </div>
                )}

                <MouseOverPopover tooltip={
                    <div style={{ padding: '6px' }}>
                        {`Let's you see how long to clear certain expeditions`}
                    </div>
                }>
                    <div style={{ position: 'relative', marginLeft: '12px', width: '24px', height: '24px' }}>
                        <Image
                            alt='on hover I in a cirlce icon, shows more information on hover'
                            fill
                            sizes="24px"
                            src={infoIcon}
                        />
                    </div>
                </MouseOverPopover>
            </div>
            <div className='importantText'
                style={{
                    display: 'flex',
                    // flex: '1',
                    flexDirection: 'column',
                    // alignSelf: 'flex-start',
                    margin: data.AscensionCount >= 14 ? "6px 0 0 0" : '6px 12px 0',
                    border: '1px solid white',
                    borderRadius: '12px',
                    width: '620px',
                    backgroundColor: 'rgba(255,255,255, 0.07)',
                    padding: '6px 6px 6px 6px',
                    maxHeight: '100%'
                }}
            >

                <div style={{ width: '100%', overflowY: 'auto', overflowX: 'hidden', maxHeight: '100%' }}>
                    {zoneToClear && (
                        <div
                            style={{
                                position: 'relative', width: '600px', height: '150px'
                            }}
                        >

                            <div style={{ position: 'absolute', width: '600px', height: '150px', top: '0', left: '0' }}>
                                <Image
                                    alt='on hover I in a cirlce icon, shows more information on hover'
                                    fill
                                    sizes="600px"
                                    src={zone_data[zoneToClear.ID].img}
                                />
                            </div>
                            {/* Center title */}
                            <div style={{
                                position: 'absolute', top: '5%', left: '0', fontWeight: 'bold', fontSize: '16px',

                                display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%'
                            }}>
                                {`${zoneToClear.label} (${BonusMap[zoneToClear.bonus_id].label})`}
                            </div>

                            {/* Hours to Run */}
                            <div style={{
                                position: 'absolute', top: '5%', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', width: '100%', marginLeft: '-6px',
                            }}
                            >
                                {`Hours: ${zoneToClear.hours.exponent > 6 ? zoneToClear.hours.toExponential(1) : zoneToClear.hours.toNumber()}`}
                            </div>


                            {/*Team Damage */}
                            <div style={{
                                position: 'absolute', bottom: '5%', display: 'flex', justifyContent: 'flex-start', alignItems: 'center', width: '100%', marginLeft: '6px',
                            }}
                            >
                                {`Team Damage: ${zoneToClear.team.damage.exponent > 100 ? zoneToClear.team.damage.toExponential(1) : zoneToClear.team.damage.toExponential(2)}`}
                            </div>

                            {/*Target HP */}
                            <div style={{
                                position: 'absolute', top: '5%', display: 'flex', justifyContent: 'flex-start', alignItems: 'center', width: '100%', marginLeft: '6px',
                            }}
                            >
                                {`HP Left: ${zoneToClear.remaining_hp.exponent > 100 ? zoneToClear.remaining_hp.toExponential(1) : zoneToClear.remaining_hp.toExponential(2)}`}
                            </div>


                            {/*Target Wave */}
                            <div style={{
                                position: 'absolute', bottom: '5%', left: '0',

                                display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%'
                            }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <div>
                                        {`Wave: `}
                                    </div>
                                    <input
                                        aria-label='What wave we want to get to'
                                        style={{
                                            //  borderRadius: '4px',
                                            width: '60px',
                                            //    height: '65%', 
                                            //    backgroundColor: index % 2 === 0 ? '#2D2D2D' : '#353535'
                                            backgroundColor: '#f3f0f5',
                                            marginLeft: '6px'
                                        }}
                                        type='number'
                                        value={targetWave === -1 ? zoneToClear.Room : targetWave}
                                        onChange={
                                            (inner_e) => {
                                                try {
                                                    let x = Number(inner_e.target.value);
                                                    if (x < 0) {
                                                        return;
                                                    }
                                                    x = Math.floor(x);
                                                    if (x < zoneToClear.Room) {
                                                        return;
                                                    }
                                                    setTargetWave(x);
                                                    setManualTargetWave(true);
                                                }
                                                catch (err) {
                                                    console.log(err);
                                                }
                                            }}
                                        min="0"
                                        max="99999999"
                                    />
                                </div>
                            </div>

                            {/* Which Team to run */}
                            <div style={{
                                position: 'absolute', bottom: '5%', right: '6px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', width: '25%', marginLeft: '-6px'
                            }}
                            >
                                <select
                                    className='importantText'
                                    aria-label='Select which team to use'
                                    style={{ maxWidth: '144px', marginLeft: '12px', backgroundColor: '#171717', borderRadius: '4px' }}
                                    onChange={
                                        (selected_mode) => {
                                            // selected_mode.target.value
                                            setTeamToRun(Number(selected_mode.target.value));
                                        }
                                    }
                                    defaultValue={'None'}
                                >
                                    {data.PetsExpeditionLoadout.map((cur_team, index) => {

                                        if (index === 0) return null;
                                        return (
                                            <option
                                                value={index}
                                                key={`${cur_team.Name}` + ` ${index}` + `${BonusMap[zoneToClear.bonus_id].label}`}
                                            >
                                                {`${cur_team.Name}`}
                                            </option>
                                        )
                                    })}
                                </select>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {/* <div id='in_content_flex' style={{ display: 'flex', alignItems: 'center', marginTop: '6px' }} /> */}
        </>
    )
}


/**
 * Zones provides the core implementation for the Zones routine used in this module.
 *
 * @returns {*} Computed value or rendered markup produced by Zones.
 */
export default function Zones() {

    // Server snapshot keeps the hydration render on defaults; stored values apply right after.
    const hydrated = useHydrated();
    useEffect(() => {
        if (isMobile) {
            setTimeout(() => {
                const viewport = document.querySelector('meta[name="viewport"]');
                if (viewport instanceof HTMLMetaElement) {
                    viewport.content = "initial-scale=0.1";
                    viewport.content = "width=1200";
                }
            }, 500);
        }
    }, []);

    const [clientData, setData] = useLocalStorage('userData', DefaultSave);
    const data = hydrated ? clientData : DefaultSave;

    const [zoneToClear, setZoneToClear] = useState(null);
    const [hasLocked, setHasLocked] = useState(false);

    // Derived from the save during render and shared by the expedition and card views.
    const zonesInfo = useMemo(() => {
        let current_zones = [];
        let all_zones = [];
        let unlocked_ids = {};
        let unlocked_zones = {};


        data.ExpeditionsCollection.forEach((curr_zone, index) => {
            if (curr_zone.ID === 0) return;
            if(!zone_data[curr_zone.ID]) return;

            let zone = JSON.parse(JSON.stringify(curr_zone));

            let curr_hp = mathHelper.createDecimal(zone.CurrentHPBD ? zone.CurrentHPBD : zone.CurrentHP);//s
            let max_hp = calc_max_hp(curr_zone, data);

            zone.curr_hp = curr_hp;
            zone.max_hp = max_hp;
            if(data.AscensionCount < 14) {
                zone.total_hp = calc_total_hp(zone, data, {});
            } else { //Don't calc this all the time after reaching card_focus, since it is unnecessary
                zone.total_hp = curr_hp;
            }
            zone.label = zone_data[curr_zone.ID]?.label;
            zone.order = zone_data[curr_zone.ID].order;
            zone.bonus_id = zone_data[curr_zone.ID].bonus_id;
            unlocked_ids[zone_data[curr_zone.ID].bonus_id] = zone;
            if(data.AscensionCount >= 30) {
                for(let i = 0; i < zone.CardFound.length; i++) {
                    if(zone.CardFound[i] == 1)
                        zone.CardFound[i] = 38;
                }
            }
            if(data.AscensionCount >= 40) {
                for(let i = 0; i < zone.CardFound.length; i++) {
                    if(zone.CardFound[i] == 3)
                        zone.CardFound[i] = 39;
                }
            }

            all_zones.push(zone);
            if (curr_zone.Locked === 0) return;
            unlocked_zones[curr_zone.ID] = true;
            current_zones.push(zone);
        });
        current_zones.sort((a, b) => a.order - b.order);
        all_zones.sort((a, b) => a.order - b.order);

        return { current_zones, all_zones, unlocked_ids, unlocked_zones };
    }, [data]);
    const outerCurrentZones = zonesInfo.current_zones;

    const [targetWave, setTargetWave] = useState(-1);
    //reset value to default before loading the actual save file
    const [loadedData, setLoadedData] = useState(data);
    if (loadedData !== data) {
        setLoadedData(data);
        setTargetWave(-1);
    }
    const [manualTargetWave, setManualTargetWave] = useState(false);
    const [selectedZone, setSelectedZone] = useState(-1);
    const [teamToRun, setTeamToRun] = useState(1);


    return (
        <div
            style={{
                display: 'flex',
                // flexDirection: 'column',
                flex: '1',
                backgroundColor: 'black',
                position: 'relative',
                padding: '12px 12px 3px 12px',
                // overflowY: 'hidden',
                // overflowX:'hidden',
            }}
        >




            {/* Only displayed if A < 14, but still used for come zone calculations */}
            <ExpeditionFocus
                zoneToClear={zoneToClear}
                setZoneToClear={setZoneToClear}
                hasLocked={hasLocked}
                setHasLocked={setHasLocked}
                zonesInfo={zonesInfo}
                targetWave={targetWave}
                setTargetWave={setTargetWave}
                selectedZone={selectedZone}
                setSelectedZone={setSelectedZone}
                manualTargetWave={manualTargetWave}
                setManualTargetWave={setManualTargetWave}
                teamToRun={teamToRun}
                setTeamToRun={setTeamToRun}
                TimeToClear={
                    <TimeToClear
                        data={data}
                        zoneToClear={zoneToClear}
                        setSelectedZone={setSelectedZone}
                        setManualTargetWave={setManualTargetWave}
                        targetWave={targetWave}
                        setTargetWave={setTargetWave}
                        hasLocked={hasLocked}
                        outerCurrentZones={outerCurrentZones}
                        setTeamToRun={setTeamToRun}
                    />
                }
            />

            <div style={{ position: 'relative' }}>
                <CardFocus outerCurrentZones={zonesInfo.all_zones} outerUnlockedIDs={zonesInfo.unlocked_zones}
                    TimeToClear={
                        <TimeToClear
                            data={data}
                            zoneToClear={zoneToClear}
                            setSelectedZone={setSelectedZone}
                            
                        setManualTargetWave={setManualTargetWave}
                            targetWave={targetWave}
                            setTargetWave={setTargetWave}
                            hasLocked={hasLocked}
                            outerCurrentZones={outerCurrentZones}
                            setTeamToRun={setTeamToRun}
                        />
                    }
                />

            </div>




            <div id='right_pillar' style={{ position: 'absolute', bottom: '0px', right: '0', display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-end', }} />
        </div>
    );
}
