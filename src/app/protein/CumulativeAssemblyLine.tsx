import { useState } from 'react';

import { BonusMap, dividingBonusArray } from '../util/itemMapping';
import farmingHelper from '../util/farmingHelper';
import helper from '../util/helper';

import rightArrow from '@images/icons/right_arrow_white.svg';
import lockedAssembly from '@images/farming/assembly/Not_Unlocked.png';

import Image from 'next/image';

/**
 * Shows the cumulative assembly bonus for a specific line, toggling locked
 * visuals when future levels are below the starting requirement.
 *
 * @param {{ line: any, al_level: number, key_inner: number, futureLevel: number }} props - Assembly line rendering data.
 * @returns {JSX.Element} Bonus row with iconography and projected values.
 */
const AssemblyInnerBonus = ({ line, al_level, key_inner, futureLevel, preload }) => {

    const [showLocked, setShowLocked] = useState(false);

    let data = BonusMap[line.ID];
    if (!data) {
        data = BonusMap['_'];
    }
    let bonusAmount = farmingHelper.calcAssemblyLine(line, al_level);
    // let futureBonusAmount = farmingHelper.calcAssemblyLine(line, al_level + 1);
    let futureBonusAmount = farmingHelper.calcAssemblyLine(line, futureLevel);
    let locked = false;
    if (futureLevel < line.StartingLevel) {
        locked = true;
    }

    try {
        if (!data.label) {
            let bigsad = -1;
        }
    }
    catch (err) {
        console.log(err);
        let bigsad = -1;
    }
    return (
        <div
            onMouseEnter={(e) => { setShowLocked(true) }}
            onMouseLeave={(e) => { setShowLocked(false) }}
            key={key_inner}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', width: '100%', height: '58px' }}
        >
            {data.img && (
                <Image
                    alt={`in game ${data.label} assembly line image`}
                    src={!locked || showLocked ? data.img : lockedAssembly}
                    style={{ height: 'auto', width: '95%' }}
                    preload={preload}
                    // fill
                />
            )}
            {(!locked || showLocked) && (
                <div
                    className='textMedium blackTextStroke1'
                    // className='textMedium' 
                    style={{
                        left: '14.5%',
                        width: '82%',
                        position: 'absolute', color: `rgba(255,255,255,0.9)`,
                        fontWeight: 'bold',
                        fontSize: '30px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                >
                    <div style={{
                        marginRight: '12px',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis'
                    }}
                    >
                        {data.label}
                    </div>
                    <div style={{ fontSize: '24px', marginLeft: 'auto', marginRight: '6px', marginTop: '0px' }}>
                        {`${dividingBonusArray.indexOf(data.id) > -1 ? '/' : 'x'}${helper.formatNumberString(bonusAmount)}`}
                    </div>

                    <div style={{ height: '32px', width: '32px', position: 'relative', margin: '0 -3px' }}>
                        <Image
                            alt='arrow point to the right'
                            src={rightArrow}
                            fill
                            sizes="32px"
                        />
                    </div>


                    {/* <img alt='arrow point to the left' src={rightArrow} style={{ width: '32px', margin: '0 -3px' }} /> */}


                    <div style={{ fontSize: '24px', marginLeft: '6px', marginTop: '0px' }}>
                        {`${dividingBonusArray.indexOf(data.id) > -1 ? '/' : 'x'}${helper.formatNumberString(futureBonusAmount)}`}
                    </div>
                </div>
            )}
        </div>
    )
}



const CumulativeAssemblyLine = ({
    data,
    simplifiedView,
    assemblyID,
    currentLevel,
    count,
    totalCost,
    index,
    futureLevel,
    lcpBonusID
}) => {
    let assembly = data.AssemblerCollection[assemblyID];
    if (!assembly)
        return null;

    return (
        <div
            key={assemblyID}
            style={{
                backgroundColor: 'rgba(255,255,255, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'column',
                marginTop: index > 1 ? '24px' : '3px',
                marginRight: '3px',
                borderRadius: '6px'
            }}
        >

            <div className='importantText'
                style={{
                    backgroundColor: 'rgba(255,255,255, 0.12)',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '24px',
                    borderRadius: '6px'
                }}
            >
                <div style={{ marginLeft: '6px' }}>
                    Purchase Assembly {assemblyID + 1}
                </div>
                <div style={{
                    marginRight: '6px',
                    display: 'flex',
                    alignContent: 'center'
                }}>
                    <div>
                        {`Level:`}
                    </div>
                    <div
                        className={(futureLevel - currentLevel) > 1 ? 'elementToFadeInAndOut' : ''}
                        style={{
                            marginLeft: '3px',
                            color: (futureLevel - currentLevel) > 1 ? 'rgb(66, 174, 41)' : '',
                            fontWeight: (futureLevel - currentLevel) > 1 ? 'bold' : ''
                        }}>
                        {`${currentLevel} -> ${futureLevel}`}
                    </div>

                </div>
            </div>


            <div
                style={{
                    marginTop: '12px'
                }}
            >
                {!simplifiedView && (
                    <>
                        {assembly.BonusList.map((e, inner_index) => {
                            return <AssemblyInnerBonus
                                key={inner_index}
                                key_inner={inner_index}
                                line={e}
                                al_level={assembly.Level}
                                futureLevel={futureLevel}
                                preload={e.ID === lcpBonusID}
                            />
                        })}
                    </>

                )}
                <div style={{ marginBottom: '6px' }}></div>
            </div>


            <div className='importantText'
                style={{
                    backgroundColor: 'rgba(255,255,255, 0.12)',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '24px',
                    borderRadius: '6px'
                }}
            >
                <div style={{ marginLeft: '6px' }}>
                    Cost: {helper.formatNumberString(totalCost)}
                </div>
                <div style={{ marginRight: '6px' }}>
                    Purchases: {count}
                </div>
            </div>
        </div>
    )
}


export default CumulativeAssemblyLine;
