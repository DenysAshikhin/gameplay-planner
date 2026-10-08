"use client"

import { useRouter } from 'next/navigation';

/**
 * HeaderRedirect provides the core implementation for the HeaderRedirect routine used in this module.
 *
 * @returns {*} Computed value or rendered markup produced by HeaderRedirect.
 */
export default function HeaderRedirect () {
    const router = useRouter();
    return <div
        className="hover"
        style={{ position: 'absolute', top: '0', left: '0', height: "36px", width: '100vw', zIndex: '2' }}
        onClick={() => {
            router.push('/page_selection')
        }}>

    </div>
}
