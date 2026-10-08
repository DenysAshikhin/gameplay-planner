"use client"

import { useEffect } from 'react';
import { clarity } from 'react-microsoft-clarity';
// Start seeing data on the Clarity dashboard with your id



/**
 * Mounts the Microsoft Clarity tracking script once the client has hydrated,
 * preventing server-side rendering issues while keeping the DOM footprint
 * empty.
 *
 * @returns {JSX.Element} A no-op fragment used to trigger analytics setup on mount.
 */
export default function Home() {
    useEffect(() => {
        clarity.init('l9ob1f8705');
    }, [])

    return (
        <></>
    )
}
